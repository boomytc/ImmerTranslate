import { STOKEY_SYNC } from "../config";
import { storage } from "./storage";
import { isSameStorageValue } from "./storageEquality";
import { kissLog } from "./log";
import { normalizeRemoteSyncValue, syncData } from "./sync";

/** Run synchronization independently of the lifetime of a React subscriber. */
export function syncStorageState(key, syncKey, state, revision, value) {
  return state.enqueueSync(async () => {
    const requestEditVersion = state.editVersion;
    const committedVersion = state.committedEditVersion;
    const isCurrent = () =>
      state.revision === revision &&
      state.editVersion === requestEditVersion &&
      !state.hasPendingEdits &&
      !state.isRecovering;
    if (!isCurrent() || !state.dirty) return;
    let recoveredInWriteQueue = false;
    try {
      const request = await storage.withTransaction(async (transaction) => {
        const batch = await transaction.getObjs([key, STOKEY_SYNC]);
        return { value: batch[key], config: batch[STOKEY_SYNC] };
      });
      if (!isCurrent()) return;
      if (!isSameStorageValue(value, request.value)) {
        await state.load();
        state.scheduleSync();
        return;
      }
      const result = await syncData(syncKey, request.value, {
        deferCommit: true,
        isRequestCurrent: isCurrent,
        syncConfig: request.config,
      });
      if (!result) return;
      const nextValue = result.isNew
        ? normalizeRemoteSyncValue(key, result.value)
        : result.value;
      const accepted = await state.enqueueWrite(async () => {
        try {
          const committed = await result.commit({
            applyValue: async (transaction) => {
              if (result.isNew) await transaction.setObj(key, nextValue);
            },
            isCurrent,
            shouldRetry: () =>
              state.snapshot.data !== null &&
              state.committedEditVersion !== committedVersion,
            getRetryTimestamp: () => state.editTimestamp,
          });
          // Accept the receipt before queued invalidation reads can run.
          if (committed && isCurrent()) {
            if (result.isNew) state.acceptValue(nextValue);
            else state.markSynced(revision);
          }
          return committed;
        } catch (error) {
          if (
            error?.storageRecoveryFailed ||
            error?.storageOutcome === "unknown"
          ) {
            recoveredInWriteQueue = true;
            await state.recover(error);
          }
          throw error;
        }
      });
      if (!accepted && state.dirty) state.scheduleSync();
    } catch (error) {
      kissLog("Sync failed", syncKey, error);
      if (
        !recoveredInWriteQueue &&
        (error?.storageRecoveryFailed || error?.storageOutcome === "unknown")
      ) {
        await state
          .enqueueWrite(() => state.recover(error))
          .catch((readError) =>
            kissLog("Reload after sync failure", readError)
          );
      }
    }
  });
}
