/**
 * 添削会 進捗報告フォーム → 各講師の生徒管理シート「フォーム回答」タブに転記
 *
 * 講師名と生徒管理シートは「SnsClub講師一覧」（通常講師・専属講師タブ）から自動で読む。
 * 回答の講師名が一覧の講師名と一致したら、その講師の生徒管理シートに書き込む。
 *
 * 使い方（新しいGASプロジェクトで）
 *  1. このコードを貼って保存
 *  2. createForm() を1回実行 → フォームができる（URLは実行ログに出る）
 *  3. setupTrigger() を1回実行 → 送信時の転記＋講師リストの毎日更新が動く
 */

// ===== 設定 =====
const TEACHER_LIST_ID = '1BHYSHBIJIhK8-Ob6I-0F_iPKPciS4gZ19Hm6F9xojek'; // 講師DB（2026-12-15 SnsClub講師一覧から移行）
const TEACHER_TABS = ['クラス情報管理'];  // 講師DBのタブ（通常・専属が1タブにまとまっている）
const REPORT_TAB = 'フォーム回答';   // 各講師シートに作る転記先タブ名
const FORM_TITLE = '添削会 進捗報告フォーム';

// 質問タイトル（転記の列と対応させるので、変えるときはここだけ変える）
const Q = {
  teacher:   '講師名',
  klass:     'クラス名',
  student:   '生徒名（ひらがな）',
  url:       'アカウントURL',
  stepsDone: '【初投稿がまだの方】この2週間で何ステップ進めたか',
  postsDone: '【投稿した方】この2週間で何投稿したか',
  stepsNext: '【初投稿がまだの方】次の2週間で何ステップ進めるか',
  postsNext: '【初投稿完了の方】次の2週間で何投稿するか',
  worry:     '添削会で聞きたいこと',
  textDone:  '2週間でやってきたこと（内容）',
  textNext:  '次の2週間でやること（内容）',
};

// 記入例（フォームの説明に表示）
const EX_DONE = '例：ステップ3〜5の動画を見て、プロフィール文を完成させました。リール1本の台本も書き始めました。\n例（投稿した方）：リールを3本投稿しました。保存数を増やすために表紙のデザインを変えてみました。';
const EX_NEXT = '例：ステップ6まで進めて、初投稿をします。\n例（投稿した方）：週3本のペースでリールを投稿して、ハッシュタグを見直します。';
const EX_ASK  = '例：伸びている投稿と伸びていない投稿の違いを見てほしいです。';

const CLASSES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => c + '組');

// 新しい列は後ろに足す（既存の回答の列がずれないように）
const HEADERS = ['送信日時', Q.teacher, Q.klass, Q.student, Q.url,
  Q.stepsDone, Q.postsDone, Q.stepsNext, Q.postsNext, Q.worry, Q.textDone, Q.textNext];

// ===== フォーム作成（1回だけ実行） =====
function createForm() {
  const form = FormApp.create(FORM_TITLE);
  buildForm_(form);
  PropertiesService.getScriptProperties().setProperty('FORM_ID', form.getId());
  Logger.log('回答用URL: ' + form.getPublishedUrl());
  Logger.log('編集用URL: ' + form.getEditUrl());
}

// ===== 今のフォームを作り直す（URLはそのまま。質問を全部消して並べ直す） =====
function rebuildForm() {
  const form = FormApp.openById(getFormId_());
  form.getItems().forEach(i => form.deleteItem(i));
  buildForm_(form);
  Logger.log('作り直しました: ' + form.getPublishedUrl());
}

function buildForm_(form) {
  form.setTitle(FORM_TITLE)
    .setDescription('添削会のタイミングで、この2週間の進捗を報告してください。')
    .setCollectEmail(false);

  // 数値（0以上の整数）のみ
  const num = () => FormApp.createTextValidation()
    .requireWholeNumber().setHelpText('数字だけで入力してください（例：3）').build();

  form.addListItem().setTitle(Q.teacher)
    .setChoiceValues(sortedTeacherNames_()).setRequired(true);

  form.addListItem().setTitle(Q.klass).setChoiceValues(CLASSES).setRequired(true);

  form.addTextItem().setTitle(Q.student)
    .setHelpText('ひらがなのフルネームで入力してください（例：やまだはなこ）')
    .setValidation(FormApp.createTextValidation()
      .requireTextMatchesPattern('^[ぁ-ゖー 　]+$')
      .setHelpText('ひらがなで入力してください').build())
    .setRequired(true);

  form.addTextItem().setTitle(Q.url)
    .setHelpText('InstagramアカウントのURLを貼ってください\n例：https://www.instagram.com/xxxxx/')
    .setValidation(FormApp.createTextValidation()
      .requireTextIsUrl().setHelpText('https:// から始まるURLを入力してください').build())
    .setRequired(true);

  form.addSectionHeaderItem().setTitle('2週間でやってきたこと・できたこと')
    .setHelpText('初投稿がまだの方はステップ数、投稿した方は投稿数を数字だけで入力してください（当てはまらない方は空欄でOK）');
  form.addTextItem().setTitle(Q.stepsDone).setValidation(num());
  form.addTextItem().setTitle(Q.postsDone).setValidation(num());
  form.addParagraphTextItem().setTitle(Q.textDone)
    .setHelpText('この2週間でやったことを文章で書いてください\n' + EX_DONE).setRequired(true);

  form.addSectionHeaderItem().setTitle('次の2週間でやること')
    .setHelpText('初投稿がまだの方は進めるステップ数、初投稿完了の方は投稿数を数字だけで入力してください（当てはまらない方は空欄でOK）');
  form.addTextItem().setTitle(Q.stepsNext).setValidation(num());
  form.addTextItem().setTitle(Q.postsNext).setValidation(num());
  form.addParagraphTextItem().setTitle(Q.textNext)
    .setHelpText('次の2週間でやることを文章で書いてください\n' + EX_NEXT).setRequired(true);

  form.addParagraphTextItem().setTitle(Q.worry).setHelpText(EX_ASK);
}

/** 講師名をあいうえお順に */
function sortedTeacherNames_() {
  return Object.keys(loadTeachers_()).sort((a, b) => a.localeCompare(b, 'ja'));
}

// ===== 送信トリガー設定（1回だけ実行） =====
function setupTrigger() {
  const form = FormApp.openById(getFormId_());
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'onReportSubmit')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'updateTeacherList')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('onReportSubmit').forForm(form).onFormSubmit().create();
  ScriptApp.newTrigger('updateTeacherList').timeBased().everyDays(1).atHour(4).create();
  Logger.log('トリガーを設定しました（送信時の転記／毎日4時台に講師リスト更新）');
}

// ===== 講師リストの更新（毎日自動。手動で実行してもOK） =====
function updateTeacherList() {
  const form = FormApp.openById(getFormId_());
  const item = form.getItems(FormApp.ItemType.LIST).find(i => i.getTitle() === Q.teacher);
  const names = sortedTeacherNames_();
  item.asListItem().setChoiceValues(names);
  Logger.log('講師リストを更新しました：' + names.length + '名');
}

/**
 * 講師一覧から { 講師名: 生徒管理シートID } を作る。
 * 見出し行（「講師名」「生徒管理シート」がある行）を上から5行以内で探す。
 * 生徒管理シートのセルは、URL文字列でもリンク付きテキストでもOK。
 * 稼働中/未稼働 列が「未稼働」の講師、シートが空欄の講師は除く。
 */
function loadTeachers_() {
  const ss = SpreadsheetApp.openById(TEACHER_LIST_ID);
  const map = {};
  TEACHER_TABS.forEach(tab => {
    const sh = ss.getSheetByName(tab);
    if (!sh) return;
    const range = sh.getDataRange();
    const values = range.getDisplayValues();
    const rich = range.getRichTextValues();

    let hr = -1, cName = -1, cSheet = -1, cActive = -1, cRetired = -1;
    for (let r = 0; r < Math.min(5, values.length); r++) {
      const row = values[r].map(v => String(v).trim());
      if (row.includes('講師名') && row.includes('生徒管理シート')) {
        hr = r; cName = row.indexOf('講師名'); cSheet = row.indexOf('生徒管理シート');
        cActive = row.indexOf('稼働中/未稼働');
        cRetired = row.indexOf('退職');
        break;
      }
    }
    if (hr < 0) { Logger.log(tab + '：見出し行が見つかりません'); return; }

    for (let r = hr + 1; r < values.length; r++) {
      const name = String(values[r][cName]).trim();
      if (!name) continue;
      if (cActive >= 0 && String(values[r][cActive]).includes('未稼働')) continue;
      if (cRetired >= 0 && isRetired_(values[r][cRetired])) continue; // 退職（TRUE／退職済み）は除く
      const id = sheetIdFrom_(rich[r][cSheet], values[r][cSheet]);
      if (id && !map[name]) map[name] = id;
    }
  });
  return map;
}

/** 講師DBの「退職」列：TRUE または「退職済み」なら退職扱い */
function isRetired_(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  return v === true || s.toUpperCase() === 'TRUE' || s.indexOf('退職') !== -1;
}

function sheetIdFrom_(richCell, text) {
  const urls = [];
  if (richCell) {
    if (richCell.getLinkUrl()) urls.push(richCell.getLinkUrl());
    richCell.getRuns().forEach(run => { if (run.getLinkUrl()) urls.push(run.getLinkUrl()); });
  }
  urls.push(String(text || ''));
  for (const u of urls) {
    const m = String(u).match(/\/d\/([a-zA-Z0-9_-]{20,})/);
    if (m) return m[1];
  }
  return '';
}

// ===== 送信時：講師のシートに1行追加 =====
function onReportSubmit(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ans = {};
    e.response.getItemResponses().forEach(r => {
      ans[r.getItem().getTitle()] = r.getResponse();
    });

    // 講師名だけで照合（スペースの有無・全角半角の違いは無視）
    const teacher = ans[Q.teacher];
    const teachers = loadTeachers_();
    const key = Object.keys(teachers).find(k => norm_(k) === norm_(teacher));
    if (!key) throw new Error('講師一覧に講師名がありません: ' + teacher);
    const sheetId = teachers[key];

    const sh = reportSheet_(SpreadsheetApp.openById(sheetId));

    const row = HEADERS.map(h =>
      h === '送信日時' ? e.response.getTimestamp() : (ans[h] ?? ''));
    sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

/** 転記先タブを用意する（なければ作る。見出しが古ければ今の見出しに直す） */
function reportSheet_(ss) {
  let sh = ss.getSheetByName(REPORT_TAB);
  if (!sh) {
    sh = ss.insertSheet(REPORT_TAB);
    sh.setFrozenRows(1);
  }
  const head = sh.getRange(1, 1, 1, HEADERS.length);
  if (head.getDisplayValues()[0].join('\t') !== HEADERS.join('\t')) {
    head.setValues([HEADERS]).setFontWeight('bold');
  }
  return sh;
}

function norm_(s) {
  return String(s || '').normalize('NFKC').replace(/\s/g, '');
}

function getFormId_() {
  const id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  if (!id) throw new Error('先に createForm() を実行してください');
  return id;
}

// ===== 確認用：講師一覧から何名読めるか =====
function checkTeachers() {
  const map = loadTeachers_();
  const names = Object.keys(map);
  Logger.log('読めた講師：' + names.length + '名');
  Logger.log(names.slice(0, 10).map(n => n + ' → ' + map[n]).join('\n'));
}

// ===== 確認用：講師一覧の内訳（何名が、なぜ外れたか） =====
function diagnoseTeachers() {
  const ss = SpreadsheetApp.openById(TEACHER_LIST_ID);
  const seen = {};
  TEACHER_TABS.forEach(tab => {
    const sh = ss.getSheetByName(tab);
    const range = sh.getDataRange();
    const values = range.getDisplayValues();
    const rich = range.getRichTextValues();
    let hr = -1, cName = -1, cSheet = -1, cActive = -1, cRetired = -1;
    for (let r = 0; r < Math.min(5, values.length); r++) {
      const row = values[r].map(v => String(v).trim());
      if (row.includes('講師名') && row.includes('生徒管理シート')) { hr = r; cName = row.indexOf('講師名'); cSheet = row.indexOf('生徒管理シート'); cActive = row.indexOf('稼働中/未稼働'); cRetired = row.indexOf('退職'); break; }
    }
    const c = { 名前あり: 0, 退職: 0, 未稼働: 0, シートなし: 0, 重複: 0, 採用: 0 };
    const statuses = {};
    const noSheet = [];
    for (let r = hr + 1; r < values.length; r++) {
      const name = String(values[r][cName]).trim();
      if (!name) continue;
      c.名前あり++;
      if (cRetired >= 0 && isRetired_(values[r][cRetired])) { c.退職++; continue; }
      const st = cActive >= 0 ? String(values[r][cActive]).trim() : '(列なし)';
      statuses[st || '(空欄)'] = (statuses[st || '(空欄)'] || 0) + 1;
      if (cActive >= 0 && st.includes('未稼働')) { c.未稼働++; continue; }
      const id = sheetIdFrom_(rich[r][cSheet], values[r][cSheet]);
      if (!id) { c.シートなし++; noSheet.push(name + '[' + values[r][cSheet] + ']'); continue; }
      if (seen[name]) { c.重複++; continue; }
      seen[name] = 1; c.採用++;
    }
    Logger.log(tab + '：見出し' + (hr + 1) + '行目 ' + JSON.stringify(c));
    Logger.log(tab + ' 稼働中/未稼働の値：' + JSON.stringify(statuses));
    Logger.log(tab + ' シートなし（稼働中）：' + noSheet.join('、'));
  });
}

/**
 * 添削会 進捗報告フォーム（Webアプリ版）
 * 担当講師名を「入力して検索」できるHTMLフォーム。送信すると講師の生徒管理シート「フォーム回答」タブに1行追加。
 * 講師一覧・転記先・列は コード.gs と共通（loadTeachers_ / sortedTeacherNames_ / HEADERS / Q / REPORT_TAB）。
 */

function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  t.teachers = sortedTeacherNames_();
  t.classes = CLASSES;
  return t.evaluate()
    .setTitle('添削会 進捗報告フォーム')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 画面から呼ばれる送信処理 */
function submitReport(d) {
  // --- 入力チェック（画面側でもチェックしているが念のため） ---
  const student = String(d.student || '').trim();
  if (!/^[ぁ-ゖー]+$/.test(student)) throw new Error('お名前はひらがなのみで入力してください（スペース・漢字・カタカナ不可）');
  if (!CLASSES.includes(d.klass)) throw new Error('クラス名を選んでください');
  const url = String(d.url || '').trim();
  if (!/^https?:\/\/\S+$/.test(url)) throw new Error('アカウントURLは https:// から始まるURLを入力してください');
  const nums = ['stepsDone', 'postsDone', 'stepsNext', 'postsNext'];
  nums.forEach(k => {
    const v = String(d[k] ?? '').trim();
    if (v !== '' && !/^\d+$/.test(v)) throw new Error('ステップ数・投稿数は数字だけで入力してください');
  });
  const blank = k => String(d[k] ?? '').trim() === '';
  if (blank('stepsDone') && blank('postsDone')) throw new Error('「2週間でやってきたこと」はステップ数か投稿数のどちらかを入力してください');
  if (blank('stepsNext') && blank('postsNext')) throw new Error('「次の2週間でやること」はステップ数か投稿数のどちらかを入力してください');
  if (blank('textDone')) throw new Error('「2週間でやってきたこと（内容）」を入力してください');
  if (blank('textNext')) throw new Error('「次の2週間でやること（内容）」を入力してください');

  const teachers = loadTeachers_();
  const key = Object.keys(teachers).find(k => norm_(k) === norm_(d.teacher));
  if (!key) throw new Error('担当講師名は候補の中から選んでください');

  const ans = {};
  ans[Q.teacher] = key;
  ans[Q.klass] = d.klass;
  ans[Q.student] = student;
  ans[Q.url] = url;
  nums.forEach(k => { const v = String(d[k] ?? '').trim(); ans[Q[k]] = v === '' ? '' : Number(v); });
  ans[Q.worry] = String(d.worry || '').trim();
  ans[Q.textDone] = String(d.textDone || '').trim();
  ans[Q.textNext] = String(d.textNext || '').trim();

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh = reportSheet_(SpreadsheetApp.openById(teachers[key]));
    sh.appendRow(HEADERS.map(h => h === '送信日時' ? new Date() : (ans[h] ?? '')));
  } finally {
    lock.releaseLock();
  }
  return true;
}
