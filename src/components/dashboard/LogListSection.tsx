import React from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { formatTime } from '../../lib/dateUtils';
import { DynamicIcon } from '../DynamicIcon';
import { CATEGORY_OPTIONS, type EditFormState, type Log } from './types';

interface LogListSectionProps {
    groupedLogs: Record<string, Log[]>;
    editingId: number | null;
    editForm: EditFormState;
    isUpdating: boolean;
    onEditFormChange: React.Dispatch<React.SetStateAction<EditFormState>>;
    onStartEdit: (log: Log) => void;
    onCancelEdit: () => void;
    onUpdate: (log: Log) => void;
    onDelete: (id: number) => void;
    onOpenLightbox: (log: Log) => void;
}

export const LogListSection: React.FC<LogListSectionProps> = ({
    groupedLogs,
    editingId,
    editForm,
    isUpdating,
    onEditFormChange,
    onStartEdit,
    onCancelEdit,
    onUpdate,
    onDelete,
    onOpenLightbox,
}) => {
    return (
        <div className="space-y-3 animate-in fade-in duration-300 pb-10">
            {Object.entries(groupedLogs).map(([category, items]) => {
                // '기타' 카테고리는 데이터가 있을 때만 표시
                if (category === '기타' && items.length === 0) return null;

                const categoryTotal = items.reduce((s, i) => s + (i.type === 'FOOD' ? i.calories : -Math.abs(i.calories)), 0);

                return (
                    <div
                        key={category}
                        className="space-y-2.5"
                    >
                        <h3 className="font-bold text-gray-800 dark:text-gray-200 px-1 border-l-4 border-primary pl-3 flex items-center justify-between text-sm">
                            {category}
                            <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-slate-900 px-2 py-0.5 border border-gray-200 dark:border-slate-800">
                                {categoryTotal > 0 ? '+' : ''}
                                {categoryTotal} kcal
                            </span>
                        </h3>

                        {items.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {items.map((log) =>
                                    editingId === log.id ? (
                                        <div
                                            key={log.id}
                                            className="md:col-span-2 bg-white dark:bg-slate-900/50 p-3 border border-primary/60 dark:border-primary/60 shadow-sm space-y-2 animate-in fade-in duration-200"
                                        >
                                            <div className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-slate-200">
                                                <Pencil className="w-3.5 h-3.5 text-primary" /> 기록 수정
                                                <span className="text-[10px] font-medium text-gray-400 dark:text-slate-500">{log.type === 'FOOD' ? '음식' : '운동'}</span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <div className="col-span-2 space-y-0.5">
                                                    <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">항목명</label>
                                                    <input
                                                        type="text"
                                                        value={editForm.content}
                                                        onChange={(e) => onEditFormChange((prev) => ({ ...prev, content: e.target.value }))}
                                                        className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                    />
                                                </div>
                                                <div className="space-y-0.5">
                                                    <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">칼로리 (kcal)</label>
                                                    <input
                                                        type="number"
                                                        inputMode="numeric"
                                                        value={editForm.calories}
                                                        onChange={(e) => onEditFormChange((prev) => ({ ...prev, calories: e.target.value }))}
                                                        className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                    />
                                                </div>
                                                <div className="space-y-0.5">
                                                    <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">단백질 (g)</label>
                                                    <input
                                                        type="number"
                                                        inputMode="decimal"
                                                        value={editForm.protein}
                                                        onChange={(e) => onEditFormChange((prev) => ({ ...prev, protein: e.target.value }))}
                                                        className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                    />
                                                </div>
                                                <div className="col-span-2 space-y-0.5">
                                                    <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">구분</label>
                                                    <select
                                                        value={editForm.category}
                                                        onChange={(e) => onEditFormChange((prev) => ({ ...prev, category: e.target.value }))}
                                                        className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white cursor-pointer"
                                                    >
                                                        {CATEGORY_OPTIONS.map((opt) => (
                                                            <option
                                                                key={opt.value}
                                                                value={opt.value}
                                                            >
                                                                {opt.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>
                                            {log.type === 'EXERCISE' && (
                                                <p className="text-[10px] text-gray-400 dark:text-slate-500 ml-1">운동 기록은 입력한 칼로리에 -를 붙여 저장됩니다.</p>
                                            )}
                                            <div className="flex justify-end gap-2 pt-0.5">
                                                <button
                                                    onClick={onCancelEdit}
                                                    className="px-3 py-1.5 text-xs font-bold border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                                                >
                                                    취소
                                                </button>
                                                <button
                                                    onClick={() => onUpdate(log)}
                                                    disabled={isUpdating}
                                                    className="px-3 py-1.5 text-xs font-bold bg-primary text-white hover:opacity-90 disabled:opacity-50 flex items-center gap-1 transition-opacity"
                                                >
                                                    <Check className="w-3.5 h-3.5" /> {isUpdating ? '저장 중...' : '저장'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div
                                            key={log.id}
                                            className="group bg-white dark:bg-slate-900/50 p-3 border border-gray-200 dark:border-slate-800 shadow-sm flex items-center justify-between hover:border-primary/50 dark:hover:border-primary/50 transition-all"
                                        >
                                            <div className="flex items-center gap-3 overflow-hidden">
                                                {log.image_key && (
                                                    <button
                                                        onClick={() => onOpenLightbox(log)}
                                                        className="shrink-0 overflow-hidden border border-gray-100 dark:border-slate-800 hover:border-primary/60 transition-colors"
                                                        title="사진 크게 보기"
                                                    >
                                                        <img
                                                            src={`/api/images/view?key=${encodeURIComponent(log.image_key)}`}
                                                            alt={log.content}
                                                            loading="lazy"
                                                            className="w-10 h-10 object-cover"
                                                        />
                                                    </button>
                                                )}
                                                <div
                                                    className={cn(
                                                        'w-9 h-9 flex items-center justify-center shrink-0 border border-gray-100 dark:border-slate-800',
                                                        log.type === 'FOOD' ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-500 dark:text-orange-400' : 'bg-purple-50 dark:bg-purple-900/20 text-purple-500 dark:text-purple-400',
                                                    )}
                                                >
                                                    <DynamicIcon
                                                        type={log.type}
                                                        content={log.content}
                                                        className="w-4 h-4"
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-sm text-gray-900 dark:text-slate-100 truncate">{log.content}</p>
                                                    <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-slate-400 font-medium">
                                                        <span className={cn(log.type === 'FOOD' ? 'text-orange-600 dark:text-orange-400' : 'text-purple-600 dark:text-purple-400')}>{log.calories} Kcal</span>
                                                        <span className="w-px h-2 bg-gray-300 dark:bg-slate-700" />
                                                        <span>{log.protein}g 단백질</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[10px] text-gray-400 dark:text-slate-500 font-mono">{formatTime(log.created_at)}</span>
                                                <button
                                                    onClick={() => onStartEdit(log)}
                                                    className="p-1.5 text-gray-300 hover:text-primary transition-colors opacity-0 group-hover:opacity-100"
                                                    title="수정"
                                                >
                                                    <Pencil className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    onClick={() => onDelete(log.id)}
                                                    className="p-1.5 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                                    title="삭제"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ),
                                )}
                            </div>
                        ) : (
                            <div className="py-5 bg-gray-50/50 dark:bg-slate-900/20 border border-dashed border-gray-200 dark:border-slate-800/50 flex items-center justify-center text-gray-400 dark:text-slate-600 text-[11px]">
                                <p>기록된 데이터가 없습니다.</p>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};
