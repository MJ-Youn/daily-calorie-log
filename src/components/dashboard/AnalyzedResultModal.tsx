import React from 'react';
import { CheckCircle, Trash2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui';
import { CATEGORY_OPTIONS, type AnalyzedItem } from './types';

interface AnalyzedResultModalProps {
    items: AnalyzedItem[];
    isSaving: boolean;
    onClose: () => void;
    onSave: () => void;
    onRemoveItem: (index: number) => void;
    onUpdateCategory: (index: number, newCategory: string) => void;
}

export const AnalyzedResultModal: React.FC<AnalyzedResultModalProps> = ({
    items,
    isSaving,
    onClose,
    onSave,
    onRemoveItem,
    onUpdateCategory,
}) => {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white dark:bg-gray-900 shadow-2xl max-w-lg w-full max-h-[80vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 border border-gray-200 dark:border-gray-700">
                <div className="p-5 border-b dark:border-gray-800 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
                    <h3 className="font-bold text-lg dark:text-white">분석 결과 ({items.length}개 항목)</h3>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        title="닫기"
                        aria-label="닫기"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-4 overflow-y-auto space-y-3 flex-1">
                    {items.map((item, idx) => (
                        <div
                            key={idx}
                            className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 p-4 border border-gray-200 dark:border-gray-700"
                        >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className={cn('w-2 h-2 rounded-full shrink-0', item.type === 'FOOD' ? 'bg-orange-500' : 'bg-purple-500')} />
                                <div className="font-bold text-gray-900 dark:text-white truncate">{item.name}</div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className="bg-white dark:bg-gray-700 px-2 py-0.5 text-xs font-medium border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">{item.calories} kcal</span>
                                    {item.protein > 0 && <span className="bg-white dark:bg-gray-700 px-2 py-0.5 text-xs font-medium border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">단 {item.protein}g</span>}
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 ml-4">
                                <select
                                    value={item.category || 'OTHER'}
                                    onChange={(e) => onUpdateCategory(idx, e.target.value)}
                                    className="text-xs border-none bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 py-1 px-2 focus:ring-0 cursor-pointer"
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
                                <button
                                    onClick={() => onRemoveItem(idx)}
                                    className="text-gray-400 hover:text-red-500 p-1.5 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="p-5 border-t dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 flex gap-3">
                    <Button
                        onClick={onClose}
                        className="flex-1 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700 h-12 text-base"
                    >
                        취소
                    </Button>
                    <Button
                        onClick={onSave}
                        isLoading={isSaving}
                        className="flex-[2] bg-green-600 hover:bg-green-700 text-white h-12 text-base shadow-green-600/20 shadow-lg"
                    >
                        <CheckCircle className="w-5 h-5 mr-2" /> 모두 저장하기
                    </Button>
                </div>
            </div>
        </div>
    );
};
