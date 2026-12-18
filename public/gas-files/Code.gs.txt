function doGet(e) {
  var rawPage = (e && e.parameter && e.parameter.page) ? String(e.parameter.page) : '';
  var initialPage = rawPage.replace(/[^a-zA-Z0-9_/-]/g, '');
  var html = HtmlService.createHtmlOutputFromFile('Index')
    .getContent()
    .replace('__GS_INITIAL_PAGE__', function () {
      return JSON.stringify(initialPage);
    });
  return HtmlService.createHtmlOutput(html)
    .setTitle('경산잇다 — 경산 지역 모임 및 팀 프로젝트')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
