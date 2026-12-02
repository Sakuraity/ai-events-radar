/**
 * Classify tweet text for x-display whitelist filter.
 * Returns: { simplified, traditional, english, unknown, confidence }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.XDisplayLanguage = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const SIMPLIFIED_MARKERS = new Set(
    '国会说了爱国产党门头发无东杂志复杂里后干并开始启航吗呢啊觉院里云技术网络视频图像数据库处理语言过滤显示扩展软件硬件台湾这里们听话为电脑'.split(
      ''
    )
  );

  const TRADITIONAL_MARKERS = new Set(
    '國會說了愛國產黨門頭髮無東雜誌複雜裡後乾並開始啟航嗎呢啊覺院裡雲技術網絡視頻圖像數據庫處理語言過濾顯示擴展軟件硬體臺灣這裡們聽話為電腦'.split(
      ''
    )
  );

  const HAN_REGEX = /\p{Script=Han}/u;
  const LATIN_REGEX = /[A-Za-z]/;

  function meaningfulChars(text) {
    return (text || '').replace(/[\s\d\p{P}\p{S}\p{Z}]/gu, '');
  }

  function analyze(text) {
    const raw = text || '';
    const meaningful = meaningfulChars(raw);
    if (!meaningful.length) {
      return {
        simplified: false,
        traditional: false,
        english: false,
        unknown: true,
        confidence: 'low',
      };
    }

    let han = 0;
    let latin = 0;
    let simpMarks = 0;
    let tradMarks = 0;

    for (const ch of meaningful) {
      if (LATIN_REGEX.test(ch)) latin += 1;
      else if (HAN_REGEX.test(ch)) {
        han += 1;
        if (SIMPLIFIED_MARKERS.has(ch)) simpMarks += 1;
        if (TRADITIONAL_MARKERS.has(ch)) tradMarks += 1;
      }
    }

    const letterTotal = han + latin;
    if (letterTotal === 0) {
      return {
        simplified: false,
        traditional: false,
        english: false,
        unknown: true,
        confidence: 'low',
      };
    }

    const hanRatio = han / letterTotal;
    const latinRatio = latin / letterTotal;

    const flags = {
      simplified: false,
      traditional: false,
      english: false,
      unknown: false,
      confidence: 'medium',
    };

    if (hanRatio < 0.15 && latinRatio >= 0.35) {
      flags.english = true;
      flags.confidence = 'high';
      return flags;
    }

    if (hanRatio >= 0.35) {
      if (simpMarks > tradMarks + 1) {
        flags.simplified = true;
        flags.confidence = 'high';
      } else if (tradMarks > simpMarks + 1) {
        flags.traditional = true;
        flags.confidence = 'high';
      } else if (simpMarks > 0 && tradMarks === 0) {
        flags.simplified = true;
      } else if (tradMarks > 0 && simpMarks === 0) {
        flags.traditional = true;
      } else {
        flags.simplified = hanRatio >= 0.5;
        flags.traditional = hanRatio >= 0.5;
        flags.confidence = 'low';
      }
      if (latinRatio >= 0.25) flags.english = true;
      return flags;
    }

    if (latinRatio >= 0.5) {
      flags.english = true;
      if (han >= 2 && simpMarks >= tradMarks) flags.simplified = true;
      if (han >= 2 && tradMarks >= simpMarks) flags.traditional = true;
      return flags;
    }

    if (han >= 3) {
      if (simpMarks >= tradMarks) flags.simplified = true;
      if (tradMarks >= simpMarks) flags.traditional = true;
      return flags;
    }

    flags.unknown = true;
    flags.confidence = 'low';
    return flags;
  }

  function matchesWhitelist(analysis, show) {
    if (analysis.unknown && analysis.confidence === 'low') {
      return true;
    }
    if (show.simplified && analysis.simplified) return true;
    if (show.traditional && analysis.traditional) return true;
    if (show.english && analysis.english) return true;
    if (
      !analysis.simplified &&
      !analysis.traditional &&
      !analysis.english &&
      analysis.unknown
    ) {
      return true;
    }
    return false;
  }

  return { analyze, matchesWhitelist, meaningfulChars };
});