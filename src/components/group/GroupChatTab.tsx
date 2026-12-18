import type { User } from 'firebase/auth';
import { Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { api, ApiError } from '../../api.ts';
import type { GroupMessage, ToastKind, UserProfile } from '../../types.ts';
import { formatTimeOnly } from '../../utils/format.ts';

interface GroupChatTabProps {
  groupId: string;
  messages: GroupMessage[];
  user: User;
  profile: UserProfile;
  isHost: boolean;
  onToast: (kind: ToastKind, text: string) => void;
}

export function GroupChatTab({
  groupId,
  messages,
  user,
  profile,
  isHost,
  onToast,
}: GroupChatTabProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const submitMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await api.sendMessage(groupId, user, profile, isHost, trimmed);
      setText('');
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '메시지 전송에 실패했습니다.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submitMessage();
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await api.deleteMessage(groupId, messageId);
    } catch (err) {
      onToast('error', err instanceof ApiError ? err.message : '메시지 삭제에 실패했습니다.');
    }
  };

  return (
    <div className="flex flex-col">
      <div className="border-b border-slate-200 pb-3">
        <h2 className="text-base font-bold text-slate-900">그룹 채팅</h2>
        <p className="mt-0.5 text-xs text-slate-600">
          참가한 모임원끼리 실시간으로 대화할 수 있습니다. (최근 100개 표시)
        </p>
      </div>

      <div className="h-[420px] overflow-y-auto py-4 pr-1">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center">
            <div>
              <p className="text-sm font-medium text-slate-700">아직 대화가 없습니다</p>
              <p className="mt-1 text-xs text-slate-500">
                첫 인사를 남기거나 희망하는 모임 시간·장소를 이야기해 보세요.
              </p>
            </div>
          </div>
        ) : (
          <ul className="space-y-3.5">
            {messages.map((msg) => {
              const mine = msg.senderUid === user.uid;
              const canDelete = mine || isHost;
              return (
                <li
                  key={msg.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  {!mine && (
                    <span className="mb-1 text-xs font-semibold text-slate-700">
                      {msg.senderNickname}
                      {msg.isHost && (
                        <span className="ml-1 font-medium text-blue-600">· 방장</span>
                      )}
                    </span>
                  )}
                  <div className={`flex max-w-[85%] items-end gap-1.5 sm:max-w-[70%] ${mine ? 'flex-row-reverse' : 'flex-row'}`}>
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        mine
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-900'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5 text-[10px] text-slate-400 tabular-nums">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(msg.id)}
                          aria-label="메시지 삭제"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      <span>{formatTimeOnly(msg.createdAt)}</span>
                    </div>
                  </div>
                </li>
              );
            })}
            <li ref={bottomRef} />
          </ul>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-end gap-2 border-t border-slate-200 pt-3"
      >
        <div className="min-w-0 flex-1">
          <textarea
            rows={2}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="메시지를 입력하세요 (Enter 전송, Shift+Enter 줄바꿈)"
            aria-label="채팅 메시지 입력"
            className="w-full resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600"
          />
          <p className="mt-1 text-right text-[11px] text-slate-400 tabular-nums">
            {text.length}/500
          </p>
        </div>
        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="메시지 전송"
          className="mb-5 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
          전송
        </button>
      </form>
    </div>
  );
}
