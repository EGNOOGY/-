import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy, Download, FileCode2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface GasFileSpec {
  id: string;
  fileName: string;
  gasName: string;
  kind: '스크립트' | 'HTML';
  hint: string;
}

const GAS_FILES: GasFileSpec[] = [
  {
    id: 'code',
    fileName: 'Code.gs',
    gasName: 'Code.gs',
    kind: '스크립트',
    hint: '기본 Code.gs 내용을 전부 지우고 붙여넣기',
  },
  {
    id: 'index',
    fileName: 'Index.html',
    gasName: 'Index',
    kind: 'HTML',
    hint: '파일 추가(+) → HTML → 이름: Index (스타일·이미지·앱 전부 포함, 붙여넣기 후 2~3초 대기)',
  },
];

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea selection copy
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'fixed -left-[9999px] top-0 opacity-0';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function downloadText(fileName: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function GasExportPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [contents, setContents] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedIds, setCopiedIds] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const entries = await Promise.all(
          GAS_FILES.map(async (spec) => {
            const res = await fetch(`/gas-files/${spec.fileName}.txt`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`${spec.fileName} 불러오기 실패`);
            return [spec.id, await res.text()] as const;
          })
        );
        if (!cancelled) {
          setContents(Object.fromEntries(entries));
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(
            'Apps Script용 파일을 불러올 수 없습니다. AI Studio 미리보기 주소에서 열어주세요.'
          );
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCopy = async (spec: GasFileSpec) => {
    const text = contents[spec.id];
    if (!text) return;
    const ok = await copyText(text);
    if (ok) {
      setCopiedIds((prev) => ({ ...prev, [spec.id]: true }));
      setStatusMessage(`${spec.gasName} 복사 완료 (${(text.length / 1024).toFixed(1)} KB)`);
    } else {
      setExpandedId(spec.id);
      setStatusMessage(
        '자동 복사가 차단되었습니다. 아래 열린 상자에서 Ctrl+A 후 Ctrl+C로 복사해 주세요.'
      );
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        경산잇다로 돌아가기
      </button>

      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Google Apps Script 파일 복사 (2개)
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          아래 2개 파일의 <strong>복사</strong> 버튼을 눌러 Apps Script에 붙여넣으면 됩니다.
          HTML 파일은 확장자(<code>.html</code>) 없이 <code>Index</code>로 만드세요.
        </p>
      </div>

      {statusMessage && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {statusMessage}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          배포 파일 불러오는 중...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error}
        </div>
      ) : (
        <div className="space-y-3">
          {GAS_FILES.map((spec, idx) => {
            const text = contents[spec.id] ?? '';
            const kb = (text.length / 1024).toFixed(1);
            const copied = Boolean(copiedIds[spec.id]);
            const expanded = expandedId === spec.id;
            return (
              <section
                key={spec.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                        {idx + 1}
                      </span>
                      <FileCode2 className="h-4 w-4 shrink-0 text-blue-600" />
                      <h2 className="truncate font-mono text-base font-semibold text-slate-900">
                        {spec.gasName}
                      </h2>
                      <span className="text-xs text-slate-500">
                        ({spec.kind} · {kb} KB)
                      </span>
                    </div>
                    <p className="mt-1 pl-8 text-xs text-slate-600">{spec.hint}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(spec)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                        copied
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copied ? '복사됨' : '복사'}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadText(spec.fileName, text)}
                      aria-label={`${spec.fileName} 다운로드`}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : spec.id)}
                      aria-label={`${spec.fileName} 내용 펼치기`}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <textarea
                    readOnly
                    value={text}
                    onFocus={(e) => e.currentTarget.select()}
                    rows={8}
                    className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-blue-400 focus:outline-none"
                  />
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
        <h3 className="font-semibold text-slate-900">붙여넣은 뒤 배포 순서</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed sm:text-sm">
          <li>
            <strong>배포 → 새 배포 → 웹 앱</strong> 선택 (실행: <strong>나</strong>, 액세스:{' '}
            <strong>모든 사용자</strong>)
          </li>
          <li>
            생성된 <code>/exec</code> 주소에서 <strong>Google 계정으로 계속하기</strong>를 누르고
            화면에 뜨는 도메인(<code>n-...-0lu-script.googleusercontent.com</code>) 복사
          </li>
          <li>
            <strong>Firebase 콘솔</strong> (<code>ai-studio-applet-webapp-b0dba</code>) →{' '}
            <strong>Authentication → Settings → 승인된 도메인</strong>에 추가 후 새로고침
          </li>
        </ol>
      </div>
    </main>
  );
}
