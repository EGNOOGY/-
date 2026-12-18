import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'apps-script');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gs-gas-build-'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const firebaseVersion = String(pkg.dependencies.firebase || '13.5.1').replace(/^[^0-9]*/, '');

process.env.NODE_ENV = 'production';

const IMAGES = [
  { key: 'hero', file: 'hero_gyeongsan_meetup_1797571578225.jpg', width: 880, quality: 70 },
  { key: 'login', file: 'login_community_cafe_1797571576280.jpg', width: 680, quality: 68 },
  { key: 'admin', file: 'staff_login_campus_1797568318404.jpg', width: 680, quality: 68 },
];

const FIREBASE_EXTERNALS = ['firebase/app', 'firebase/auth', 'firebase/firestore'];

function escapeClosingTag(code, tag) {
  return code.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
}

function encodeCompressedImage(srcPath, width, quality) {
  const tmpImg = path.join(tmpDir, `${path.basename(srcPath)}.min.jpg`);
  try {
    execFileSync('convert', [
      srcPath,
      '-auto-orient',
      '-strip',
      '-resize',
      `${width}x>`,
      '-interlace',
      'Plane',
      '-quality',
      String(quality),
      tmpImg,
    ]);
    return `data:image/jpeg;base64,${fs.readFileSync(tmpImg).toString('base64')}`;
  } catch {
    return `data:image/jpeg;base64,${fs.readFileSync(srcPath).toString('base64')}`;
  }
}

try {
  await build({
    root,
    mode: 'production',
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: { '@': root },
    },
    build: {
      outDir: tmpDir,
      emptyOutDir: true,
      modulePreload: false,
      cssCodeSplit: false,
      assetsInlineLimit: 100_000,
      minify: 'oxc',
      rolldownOptions: {
        external: FIREBASE_EXTERNALS,
        output: {
          format: 'es',
          codeSplitting: false,
          entryFileNames: 'app.js',
          assetFileNames: 'app.[ext]',
        },
      },
    },
  });

  const builtFiles = fs.readdirSync(tmpDir);
  const jsFile = builtFiles.find((f) => f.endsWith('.js'));
  const cssFile = builtFiles.find((f) => f.endsWith('.css'));
  if (!jsFile) throw new Error('Bundled JS entry not found.');

  let jsCode = fs.readFileSync(path.join(tmpDir, jsFile), 'utf8');
  let cssCode = cssFile ? fs.readFileSync(path.join(tmpDir, cssFile), 'utf8') : '';

  // Strip unused Leaflet default PNG references (we only use L.divIcon)
  cssCode = cssCode.replace(/url\([^)]*?(?:layers|marker)[^)]*?\.png\)/g, 'none');

  // Replace root-relative image URLs with runtime asset map (stored in Assets.html)
  const assetMap = {};
  for (const img of IMAGES) {
    const abs = path.join(root, 'src', 'assets', 'images', img.file);
    if (fs.existsSync(abs)) {
      assetMap[img.key] = encodeCompressedImage(abs, img.width, img.quality);
      const literal = `/src/assets/images/${img.file}`;
      jsCode = jsCode
        .replaceAll(`"${literal}"`, `window.__GS_ASSETS__.${img.key}`)
        .replaceAll(`'${literal}'`, `window.__GS_ASSETS__.${img.key}`)
        .replaceAll(`\`${literal}\``, `window.__GS_ASSETS__.${img.key}`);
    }
  }
  if (jsCode.includes('/src/assets/images/')) {
    throw new Error('Unresolved /src/assets/images/ path remained in GAS bundle.');
  }

  fs.mkdirSync(outDir, { recursive: true });

  // Clean stale multi-file outputs from earlier 5-file GAS builds
  for (const stale of ['Styles.html', 'Assets.html', 'App.html']) {
    fs.rmSync(path.join(outDir, stale), { force: true });
    fs.rmSync(path.join(root, 'public', 'gas-files', `${stale}.txt`), { force: true });
  }

  const appsscriptJson = {
    timeZone: 'Asia/Seoul',
    dependencies: {},
    exceptionLogging: 'STACKDRIVER',
    runtimeVersion: 'V8',
    webapp: {
      executeAs: 'USER_DEPLOYING',
      access: 'ANYONE_ANONYMOUS',
    },
  };

  // Use createHtmlOutputFromFile (NOT createTemplateFromFile) so '<?' inside minified JS/CSS
  // is never evaluated as an Apps Script scriptlet.
  const codeGs = `function doGet(e) {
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
`;

  if (jsCode.includes('__GS_INITIAL_PAGE__') || cssCode.includes('__GS_INITIAL_PAGE__')) {
    throw new Error('Unexpected __GS_INITIAL_PAGE__ collision in bundle.');
  }

  const indexHtml = `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <base target="_top" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Noto+Sans+KR:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>${escapeClosingTag(cssCode, 'style')}</style>
    <script>
      (function () {
        var page = __GS_INITIAL_PAGE__;
        if (page && !window.location.hash) {
          window.location.hash = page.charAt(0) === '/' ? page : '/' + page;
        }
        if (window.google && google.script && google.script.url) {
          google.script.url.getLocation(function (loc) {
            if (loc && loc.hash && !window.location.hash) {
              window.location.hash = loc.hash;
            }
          });
        }
      })();
    </script>
    <script type="importmap">
      {
        "imports": {
          "firebase/app": "https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-app.js",
          "firebase/auth": "https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-auth.js",
          "firebase/firestore": "https://www.gstatic.com/firebasejs/${firebaseVersion}/firebase-firestore.js"
        }
      }
    </script>
  </head>
  <body class="bg-white text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
    <div id="root"></div>
    <script>window.__GS_ASSETS__=${JSON.stringify(assetMap)};</script>
    <script type="module">${escapeClosingTag(jsCode, 'script')}</script>
  </body>
</html>
`;

  const guideMd = `# 경산잇다 — Google Apps Script 배포 안내 (2파일)

## 1. Apps Script에 파일 2개 넣기

[script.google.com](https://script.google.com)에서 **새 프로젝트**를 만들고 아래 2개만 넣습니다.

1. \`Code.gs\` — 기본 파일 내용을 전부 지우고 \`Code.gs\` 붙여넣기
2. \`Index\` — 파일 추가(+) → **HTML** → 이름 \`Index\`(확장자 \`.html\` 없이) → \`Index.html\` 붙여넣기 (용량이 커서 붙여넣기 후 2~3초 기다려 주세요)

## 2. 웹 앱 배포

1. 오른쪽 상단 **배포 → 새 배포** 클릭
2. 유형: **웹 앱** / 실행: **나** / 액세스 권한: **모든 사용자**
3. **배포** 후 생성된 \`https://script.google.com/macros/s/.../exec\` 주소로 접속

## 3. Firebase 승인 도메인 등록 (필수)

1. 배포된 \`/exec\` 주소에서 **로그인 → Google 계정으로 계속하기**를 클릭합니다.
2. 화면에 표시되는 도메인(\`n-xxxx...-0lu-script.googleusercontent.com\`)을 복사합니다.
3. **Firebase 콘솔** (\`ai-studio-applet-webapp-b0dba\`) → **Authentication → Settings → 승인된 도메인 → 도메인 추가**에 붙여넣고 저장한 뒤 새로고침합니다.

## 4. 참고 사항

- 관리자 콘솔(\`egnoogy57@gmail.com\`): 홈 하단 **경산잇다** 5번 클릭, \`Ctrl+Shift+A\`, 또는 \`/exec?page=admin-console-gs\`
- Apps Script iframe 제한으로 GPS(현재 위치) 버튼은 차단될 수 있어 경산 읍·면·동 버튼 또는 지도 직접 클릭을 이용해 주세요.
- 모바일에서는 카카오톡 인앱 브라우저 대신 **크롬·사파리**로 열어 주세요.
- 추후 코드 수정 후 \`npm run build:gas\`를 실행하면 2파일이 다시 생성됩니다.
`;

  fs.writeFileSync(path.join(outDir, 'appsscript.json'), JSON.stringify(appsscriptJson, null, 2) + '\n');
  fs.writeFileSync(path.join(outDir, 'Code.gs'), codeGs);
  fs.writeFileSync(path.join(outDir, 'Index.html'), indexHtml);
  fs.writeFileSync(path.join(outDir, 'DEPLOY_GUIDE.md'), guideMd);

  // Plain-text mirrors in public/gas-files/ so the in-app copy page fetches exact bytes without HTML injection
  const publicGasDir = path.join(root, 'public', 'gas-files');
  fs.mkdirSync(publicGasDir, { recursive: true });
  fs.writeFileSync(path.join(publicGasDir, 'Code.gs.txt'), codeGs);
  fs.writeFileSync(path.join(publicGasDir, 'Index.html.txt'), indexHtml);

  console.log('Generated apps-script/ bundle:');
  for (const f of fs.readdirSync(outDir).sort()) {
    const kb = (fs.statSync(path.join(outDir, f)).size / 1024).toFixed(1);
    console.log(`  apps-script/${f} (${kb} KB)`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
