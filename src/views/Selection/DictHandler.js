import { useState } from "react";
import Button from "@mui/material/Button";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandInFlow from "../../components/ExpandInFlow";
import { AudioBtn, BaiduAudioBtn } from "./AudioBtn";
import { OPT_DICT_BING, OPT_DICT_YOUDAO } from "../../config";
import { apiMicrosoftDict, apiYoudaoDict } from "../../apis";

const DEFAULT_VISIBLE_ITEMS = 5;

function formatShowMoreLabel(i18n, hiddenCount) {
  return i18n("show_more_items").replace("{count}", String(hiddenCount));
}

function renderHighlightedSentence(sentence, word) {
  if (!sentence || !word) return sentence;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${escaped})`, "gi");
  return sentence.split(pattern).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} style={{ fontWeight: 600, color: "var(--kt-pri)" }}>
        {part}
      </span>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

function ListToggleButton({ expanded, hiddenCount, onToggle, i18n }) {
  return (
    <button
      type="button"
      className="kt-list-toggle-btn"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {expanded
        ? i18n("show_less_items")
        : formatShowMoreLabel(i18n, hiddenCount)}
    </button>
  );
}

function CollapsibleBilingualList({ items, i18n }) {
  const [expanded, setExpanded] = useState(false);
  const hasMore = items.length > DEFAULT_VISIBLE_ITEMS;
  const visibleItems =
    hasMore && !expanded ? items.slice(0, DEFAULT_VISIBLE_ITEMS) : items;

  return (
    <>
      <ul className="kt-dict-list">
        {visibleItems.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
      {hasMore && (
        <ListToggleButton
          expanded={expanded}
          hiddenCount={items.length - DEFAULT_VISIBLE_ITEMS}
          onToggle={() => setExpanded((prev) => !prev)}
          i18n={i18n}
        />
      )}
    </>
  );
}

function BingBilingualSection({ ecs, i18n }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: "10px" }}>
      <Button
        size="small"
        variant="text"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        endIcon={
          <ExpandMoreRoundedIcon
            sx={{
              fontSize: 16,
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 150ms ease-out",
            }}
          />
        }
        sx={{ px: 0.5, minHeight: 28, fontSize: "var(--kt-text-sm, 13px)" }}
      >
        {i18n("dict_bilingual")}
      </Button>
      <ExpandInFlow open={open}>
        {ecs.map(({ pos, lis }) => (
          <div key={pos} style={{ marginTop: "6px" }}>
            <div className="kt-dict-pos">{pos}</div>
            <CollapsibleBilingualList items={lis || []} i18n={i18n} />
          </div>
        ))}
      </ExpandInFlow>
    </div>
  );
}

function BingTransContent({ data, i18n }) {
  const [defsExpanded, setDefsExpanded] = useState(false);
  const [sentsExpanded, setSentsExpanded] = useState(false);

  if (!data) return null;

  const definitions = data.trs || [];
  const hasMoreDefs = definitions.length > DEFAULT_VISIBLE_ITEMS;
  const visibleDefs =
    hasMoreDefs && !defsExpanded
      ? definitions.slice(0, DEFAULT_VISIBLE_ITEMS)
      : definitions;

  const sentences = data.sentences || [];
  const hasMoreSents = sentences.length > DEFAULT_VISIBLE_ITEMS;
  const visibleSents =
    hasMoreSents && !sentsExpanded
      ? sentences.slice(0, DEFAULT_VISIBLE_ITEMS)
      : sentences;

  return (
    <div>
      {definitions.length > 0 && (
        <>
          <ul className="kt-dict-list">
            {visibleDefs.map(({ pos, def }, idx) => (
              <li key={idx}>
                {pos && <span className="kt-dict-pos">{pos}</span>}
                <span>{def}</span>
              </li>
            ))}
          </ul>
          {hasMoreDefs && (
            <ListToggleButton
              expanded={defsExpanded}
              hiddenCount={definitions.length - DEFAULT_VISIBLE_ITEMS}
              onToggle={() => setDefsExpanded((prev) => !prev)}
              i18n={i18n}
            />
          )}
        </>
      )}

      {data.presents?.length > 0 && (
        <div className="kt-dict-forms">
          <span className="kt-dict-meta-label">{i18n("dict_word_forms")}</span>
          <div className="kt-dict-forms__list">
            {data.presents.map((form, idx) => (
              <span className="kt-dict-forms__item" key={`${form}-${idx}`}>
                {form}
              </span>
            ))}
          </div>
        </div>
      )}

      {sentences.length > 0 && (
        <div style={{ marginTop: "12px" }}>
          <div className="kt-dict-section-title">{i18n("dict_examples")}</div>
          {visibleSents.map((sentence, idx) => (
            <div className="kt-dict-example" key={idx}>
              <div>{renderHighlightedSentence(sentence.eng, data.word)}</div>
              <div className="kt-dict-example__trans">{sentence.chs}</div>
            </div>
          ))}
          {hasMoreSents && (
            <ListToggleButton
              expanded={sentsExpanded}
              hiddenCount={sentences.length - DEFAULT_VISIBLE_ITEMS}
              onToggle={() => setSentsExpanded((prev) => !prev)}
              i18n={i18n}
            />
          )}
        </div>
      )}

      {data.ecs?.length > 0 && (
        <BingBilingualSection ecs={data.ecs} i18n={i18n} />
      )}
    </div>
  );
}

function YoudaoTransContent({ data, i18n }) {
  const [defsExpanded, setDefsExpanded] = useState(false);
  const [sentsExpanded, setSentsExpanded] = useState(false);

  if (!data) return null;

  const definitions = data.ec?.word?.trs || [];
  const hasMoreDefs = definitions.length > DEFAULT_VISIBLE_ITEMS;
  const visibleDefs =
    hasMoreDefs && !defsExpanded
      ? definitions.slice(0, DEFAULT_VISIBLE_ITEMS)
      : definitions;

  const sentences = data.blng_sents_part?.["sentence-pair"] || [];
  const hasMoreSents = sentences.length > DEFAULT_VISIBLE_ITEMS;
  const visibleSents =
    hasMoreSents && !sentsExpanded
      ? sentences.slice(0, DEFAULT_VISIBLE_ITEMS)
      : sentences;

  return (
    <div>
      {definitions.length > 0 && (
        <>
          <ul className="kt-dict-list">
            {visibleDefs.map(({ pos, tran }, idx) => (
              <li key={idx}>
                {pos && <span className="kt-dict-pos">{pos}</span>}
                <span>{tran}</span>
              </li>
            ))}
          </ul>
          {hasMoreDefs && (
            <ListToggleButton
              expanded={defsExpanded}
              hiddenCount={definitions.length - DEFAULT_VISIBLE_ITEMS}
              onToggle={() => setDefsExpanded((prev) => !prev)}
              i18n={i18n}
            />
          )}
        </>
      )}

      {sentences.length > 0 && (
        <div style={{ marginTop: "12px" }}>
          <div className="kt-dict-section-title">{i18n("dict_examples")}</div>
          {visibleSents.map((sentence, idx) => (
            <div className="kt-dict-example" key={idx}>
              <div>
                {renderHighlightedSentence(
                  sentence.sentence,
                  data.ec?.word?.["return-phrase"]
                )}
              </div>
              <div className="kt-dict-example__trans">
                {sentence["sentence-translation"]}
              </div>
            </div>
          ))}
          {hasMoreSents && (
            <ListToggleButton
              expanded={sentsExpanded}
              hiddenCount={sentences.length - DEFAULT_VISIBLE_ITEMS}
              onToggle={() => setSentsExpanded((prev) => !prev)}
              i18n={i18n}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 各种英文词典的解析与渲染处理器策略映射表
 */
export const dictHandlers = {
  // ------------------ 必应词典 (Bing Dictionary) ------------------
  [OPT_DICT_BING]: {
    apiFn: apiMicrosoftDict,
    reWord: (data) => data?.word,
    toText: (data) =>
      data?.trs?.map(({ pos, def }) => `${pos ? `[${pos}] ` : ""}${def}`) || [],
    uiAudio: (data) => (
      <div className="kt-dict-meta-grid">
        {data?.aus?.map(({ key, audio, phonetic }) => (
          <span className="kt-dict-meta-item" key={key}>
            <span className="kt-dict-meta-label">{key}</span>
            {phonetic && (
              <span className="kt-dict-meta-value">{`/${phonetic}/`}</span>
            )}
            <AudioBtn src={audio} />
          </span>
        ))}
      </div>
    ),
    uiTrans: (data, i18n) => <BingTransContent data={data} i18n={i18n} />,
  },

  // ------------------ 有道词典 (Youdao Dictionary) ------------------
  [OPT_DICT_YOUDAO]: {
    apiFn: apiYoudaoDict,
    reWord: (data) => data?.ec?.word?.["return-phrase"],
    toText: (data) =>
      data?.ec?.word?.trs?.map(
        ({ pos, tran }) => `${pos ? `[${pos}] ` : ""}${tran}`
      ) || [],
    uiAudio: (data, i18n) => {
      const ukPhone = data?.ec?.word?.ukphone;
      const usPhone = data?.ec?.word?.usphone;
      const word = data?.ec?.word?.["return-phrase"];
      if (!ukPhone && !usPhone && !word) return null;
      return (
        <div className="kt-dict-meta-grid">
          {(ukPhone || word) && (
            <span className="kt-dict-meta-item">
              <span className="kt-dict-meta-label">{i18n("dict_uk")}</span>
              {ukPhone && (
                <span className="kt-dict-meta-value">{`/${ukPhone}/`}</span>
              )}
              <BaiduAudioBtn text={word} lan="uk" />
            </span>
          )}
          {(usPhone || word) && (
            <span className="kt-dict-meta-item">
              <span className="kt-dict-meta-label">{i18n("dict_us")}</span>
              {usPhone && (
                <span className="kt-dict-meta-value">{`/${usPhone}/`}</span>
              )}
              <BaiduAudioBtn text={word} lan="en" />
            </span>
          )}
        </div>
      );
    },
    uiTrans: (data, i18n) => <YoudaoTransContent data={data} i18n={i18n} />,
  },
};
