import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { cn } from '../lib/utils';
import { formatTime } from '../lib/dateUtils';
import { Card, Button } from '../components/ui';
import { StatsChart } from '../components/StatsChart';
import { AdminDashboard } from '../components/AdminDashboard';
import { StatsTable } from '../components/StatsTable';
import { DynamicIcon } from '../components/DynamicIcon';
import { Send, Utensils, Activity, LogOut, CheckCircle, BarChart3, List, ShieldAlert, Sun, Moon, Trash2, Pencil, Check, Clock, Plus, Calendar, ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react';

interface Log {
    id: number;
    type: 'FOOD' | 'EXERCISE';
    content: string;
    calories: number;
    protein: number;
    created_at: string;
    recorded_date: string;
    category?: string;
    image_key?: string | null;
}

interface FrequentItem {
    type: 'FOOD' | 'EXERCISE';
    content: string;
    calories: number;
    protein: number;
    category: string | null;
    use_count: number;
}

interface StatData {
    recorded_date: string;
    total_intake: number;
    total_exercise: number;
    net_calories: number;
    total_protein: number;
}

interface AnalyzedItem {
    type: 'FOOD' | 'EXERCISE';
    name: string;
    calories: number;
    protein: number;
    category?: string;
}

interface AttachedPhoto {
    base64: string;
    mimeType: string;
    dataUrl: string;
}

/**
 * 선택한 사진을 브라우저 canvas로 최대 maxSize 픽셀, 지정한 JPEG 품질로 리사이징합니다.
 * 업로드·전송 용량을 줄이고 EXIF 회전 문제를 피하기 위해 항상 JPEG로 다시 그립니다.
 *
 * @param file 사용자가 선택한 이미지 파일
 * @param maxSize 가로·세로 중 긴 변의 최대 픽셀
 * @param quality JPEG 압축 품질 (0~1)
 * @returns data URL 접두사가 없는 base64 문자열
 */
const resizeImageToBase64 = (file: File, maxSize: number, quality: number): Promise<string> => {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            try {
                const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
                const width = Math.max(1, Math.round(image.width * scale));
                const height = Math.max(1, Math.round(image.height * scale));

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    throw new Error('Canvas is not available');
                }
                ctx.drawImage(image, 0, 0, width, height);

                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(dataUrl.replace(/^data:image\/jpeg;base64,/, ''));
            } catch (error) {
                reject(error);
            } finally {
                URL.revokeObjectURL(objectUrl);
            }
        };

        image.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Failed to load image'));
        };

        image.src = objectUrl;
    });
};

/**
 * 메인 대시보드 페이지 컴포넌트입니다.
 * 사용자의 일일 섭취 및 운동량을 기록하고, AI 분석 기능을 통한 데이터 시각화를 제공합니다.
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 */
export const DashboardPage: React.FC = () => {
    const { user, logout } = useAuth();
    const { theme, toggleTheme } = useTheme();

    const [inputMode, setInputMode] = useState<'BULK' | 'STRUCTURED'>('BULK');
    const [inputs, setInputs] = useState({
        bulk: '',
        breakfast: '',
        lunch: '',
        dinner: '',
        snack: '',
        morningExercise: '',
        eveningExercise: '',
    });

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [analyzedData, setAnalyzedData] = useState<{ items: AnalyzedItem[] } | null>(null);
    const [logs, setLogs] = useState<Log[]>([]);
    const [statsData, setStatsData] = useState<StatData[]>([]);
    const [viewMode, setViewMode] = useState<'LOG' | 'STATS' | 'ADMIN'>('LOG');
    const [statsRange, setStatsRange] = useState<'7' | '30' | 'ALL'>('7');
    const [selectedDate, setSelectedDate] = useState(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()));
    const bulkInputRef = React.useRef<HTMLTextAreaElement>(null);

    // 음식 사진 첨부 상태 (간편 입력)
    const [photo, setPhoto] = useState<AttachedPhoto | null>(null);
    const [isPhotoProcessing, setIsPhotoProcessing] = useState(false);
    const photoInputRef = React.useRef<HTMLInputElement>(null);

    // 기록 사진 크게 보기(라이트박스)
    const [lightboxLog, setLightboxLog] = useState<Log | null>(null);

    // 자주 먹는 메뉴 원클릭 입력 상태
    const [frequentItems, setFrequentItems] = useState<FrequentItem[]>([]);
    const [frequentSavingKey, setFrequentSavingKey] = useState<string | null>(null);

    // 기록 인라인 수정 상태
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editForm, setEditForm] = useState({ content: '', calories: '', protein: '', category: 'OTHER' });
    const [isUpdating, setIsUpdating] = useState(false);

    // Derived state to check if we have any input (텍스트 또는 첨부 사진)
    const hasAnyInput =
        photo !== null ||
        (inputMode === 'BULK'
            ? inputs.bulk.trim() !== ''
            : Object.entries(inputs).some(([k, v]) => {
                  return k !== 'bulk' && v.trim() !== '';
              }));

    // Use a simple boolean to control visibility if needed, but viewMode 'LOG' is primary.
    const inputsViewMode = viewMode === 'LOG';

    const navigate = useNavigate();

    const protectedFetch = React.useCallback(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const res = await fetch(input, init);
        if (res.status === 403) {
            const data = await res.clone().json().catch(() => ({}));
            if (data.error === 'Human verification required') {
                const next = encodeURIComponent(window.location.pathname + window.location.search);
                navigate(`/verify?next=${next}`);
                throw new Error('VERIFICATION_REQUIRED');
            }
        }
        return res;
    }, [navigate]);

    const handleInputChange = (field: string, value: string) => {
        setInputs((prev) => {
            return { ...prev, [field]: value };
        });
    };

    const fetchStats = React.useCallback(async () => {
        try {
            const res = await protectedFetch(`/api/stats/summary?range=${statsRange}`);
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error('[Dashboard] Failed to fetch stats:', res.status, res.statusText, errData);
                throw new Error(`Stats fetch failed: ${res.status}`);
            }
            const data = await res.json();
            if (data.stats) {
                setStatsData(data.stats);
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Error fetching stats:', error);
            }
        }
    }, [statsRange, protectedFetch]);

    const fetchLogs = React.useCallback(async () => {
        try {
            const res = await protectedFetch(`/api/logs/list?date=${selectedDate}`);
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error('[Dashboard] Failed to fetch logs:', res.status, res.statusText, errData);
                throw new Error(`Logs fetch failed: ${res.status}`);
            }
            const data = await res.json();
            if (data.logs) {
                setLogs(data.logs);
            }

            fetchStats();
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Error fetching logs:', error);
            }
        }
    }, [selectedDate, fetchStats, protectedFetch]);

    const fetchFrequent = React.useCallback(async () => {
        try {
            const res = await protectedFetch('/api/logs/frequent');
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error('[Dashboard] Failed to fetch frequent logs:', res.status, res.statusText, errData);
                return;
            }
            const data = await res.json();
            if (Array.isArray(data.items)) {
                setFrequentItems(data.items);
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Error fetching frequent logs:', error);
            }
        }
    }, [protectedFetch]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    useEffect(() => {
        fetchFrequent();
    }, [fetchFrequent]);

    // 날짜를 바꾸면 다른 날짜의 기록이 남아 있지 않도록 수정 모드와 사진 확대 보기를 닫습니다.
    useEffect(() => {
        setEditingId(null);
        setLightboxLog(null);
    }, [selectedDate]);

    useEffect(() => {
        if (viewMode === 'STATS') {
            fetchStats();
        }
    }, [viewMode, fetchStats]);

    const handlePrevDate = () => {
        const d = new Date(selectedDate);
        d.setDate(d.getDate() - 1);
        setSelectedDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(d));
    };

    const handleNextDate = () => {
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
        if (selectedDate < today) {
            const d = new Date(selectedDate);
            d.setDate(d.getDate() + 1);
            setSelectedDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(d));
        }
    };

    const processImageFile = async (file: File) => {
        if (!file.type.startsWith('image/')) {
            alert('이미지 파일만 첨부할 수 있습니다.');
            return;
        }

        setIsPhotoProcessing(true);
        try {
            const base64 = await resizeImageToBase64(file, 1024, 0.82);
            setPhoto({
                base64,
                mimeType: 'image/jpeg',
                dataUrl: `data:image/jpeg;base64,${base64}`,
            });
        } catch {
            alert('사진을 불러오지 못했습니다. 다른 사진으로 다시 시도해 주세요.');
        } finally {
            setIsPhotoProcessing(false);
        }
    };

    const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        // 같은 파일을 다시 선택해도 change 이벤트가 발생하도록 초기화합니다.
        e.target.value = '';
        if (!file) return;

        await processImageFile(file);
    };

    const handlePaste = async (e: React.ClipboardEvent<HTMLElement>) => {
        if (isPhotoProcessing) return;
        const items = e.clipboardData?.items;
        if (!items) return;

        for (const item of Array.from(items)) {
            if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                    e.preventDefault();
                    await processImageFile(file);
                    return;
                }
            }
        }
    };

    const removePhoto = () => {
        setPhoto(null);
        if (photoInputRef.current) {
            photoInputRef.current.value = '';
        }
    };

    const handleAnalyze = async () => {
        if (!hasAnyInput) return;

        setIsAnalyzing(true);
        setAnalyzedData(null);

        // Construct single proper text for AI based on mode
        let fullText = '';

        if (inputMode === 'BULK') {
            fullText = inputs.bulk;
        } else {
            fullText = [
                inputs.breakfast ? `아침 식사: ${inputs.breakfast}` : '',
                inputs.lunch ? `점심 식사: ${inputs.lunch}` : '',
                inputs.dinner ? `저녁 식사: ${inputs.dinner}` : '',
                inputs.snack ? `간식: ${inputs.snack}` : '',
                inputs.morningExercise ? `아침 운동: ${inputs.morningExercise}` : '',
                inputs.eveningExercise ? `저녁 운동: ${inputs.eveningExercise}` : '',
            ]
                .filter(Boolean)
                .join('\n');
        }

        try {
            // 텍스트와 사진을 함께 보낼 수 있습니다. (둘 다 없으면 서버가 400)
            const analyzePayload: { text?: string; imageBase64?: string; imageMimeType?: string } = {};
            if (fullText.trim() !== '') {
                analyzePayload.text = fullText;
            }
            if (photo) {
                analyzePayload.imageBase64 = photo.base64;
                analyzePayload.imageMimeType = photo.mimeType;
            }

            const res = await protectedFetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(analyzePayload),
            });

            const data = await res.json();
            // AI 분석 결과 확인 (개발 단계에서만 사용)
            if (data.error) {
                throw new Error(data.error);
            }

            // Ensure data has items array
            if (!data.items || !Array.isArray(data.items)) {
                // Fallback if valid single object returned (though we updated API)
                if (data.name) {
                    setAnalyzedData({ items: [data] });
                } else {
                    throw new Error('Invalid response format');
                }
            } else {
                setAnalyzedData(data);
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                alert('분석 실패: ' + error);
            }
        } finally {
            setIsAnalyzing(false);
        }
    };

    const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (hasAnyInput && !isAnalyzing) {
                handleAnalyze();
            }
        }
    };

    React.useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setAnalyzedData(null);
                setLightboxLog(null);
            }
        };
        if (analyzedData || lightboxLog) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [analyzedData, lightboxLog]);

    const handleSave = async () => {
        if (!analyzedData || !analyzedData.items || analyzedData.items.length === 0) return;
        setIsSaving(true);
        try {
            // 1. 첨부 사진이 있으면 먼저 R2에 업로드해 image_key를 발급받습니다.
            //    저장 위치: users/{userId}/{recorded_date}/{category}/{uuid}.jpg
            let imageKey: string | null = null;
            if (photo) {
                const uploadRes = await protectedFetch('/api/images/upload', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        imageBase64: photo.base64,
                        mimeType: photo.mimeType,
                        recorded_date: selectedDate,
                        category: analyzedData.items[0]?.category || 'OTHER',
                    }),
                });

                if (!uploadRes.ok) {
                    const uploadError = await uploadRes.json().catch(() => ({}));
                    alert('사진 업로드 실패: ' + (uploadError.error || `HTTP ${uploadRes.status}`));
                    return;
                }

                const uploadData = await uploadRes.json();
                imageKey = typeof uploadData.key === 'string' ? uploadData.key : null;
            }

            // 2. 분석된 각 항목에 같은 사진 키를 붙여 저장합니다.
            const payload = {
                items: analyzedData.items.map((item) => ({ ...item, image_key: imageKey })),
                recorded_date: selectedDate,
            };

            const res = await protectedFetch('/api/logs/batch_create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                // 입력 필드 초기화
                setInputs({
                    bulk: '',
                    breakfast: '',
                    lunch: '',
                    dinner: '',
                    snack: '',
                    morningExercise: '',
                    eveningExercise: '',
                });
                if (bulkInputRef.current) {
                    bulkInputRef.current.style.height = 'auto';
                }
                removePhoto();
                setAnalyzedData(null);
                fetchLogs();
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Save failed:', error);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('정말 삭제하시겠습니까?')) {
            return;
        }
        try {
            const res = await protectedFetch('/api/logs/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            });
            if (res.ok) {
                fetchLogs();
            } else {
                alert('삭제 실패');
            }
        } catch (error) {
             if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                 console.error('[Dashboard] Delete failed:', error);
             }
        }
    };

    const startEdit = (log: Log) => {
        setEditingId(log.id);
        setEditForm({
            content: log.content,
            // 운동은 음수로 저장되므로 편집 화면에서는 절대값으로 보여주고, 저장할 때 부호를 다시 붙입니다.
            calories: String(Math.abs(log.calories)),
            protein: String(log.protein ?? 0),
            category: log.category || 'OTHER',
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
    };

    const handleUpdate = async (log: Log) => {
        const content = editForm.content.trim();
        if (!content) {
            alert('항목명을 입력해주세요.');
            return;
        }

        const caloriesInput = Number(editForm.calories);
        if (editForm.calories.trim() === '' || !Number.isFinite(caloriesInput)) {
            alert('칼로리를 숫자로 입력해주세요.');
            return;
        }

        const proteinInput = editForm.protein.trim() === '' ? 0 : Number(editForm.protein);
        if (!Number.isFinite(proteinInput) || proteinInput < 0) {
            alert('단백질을 0 이상의 숫자로 입력해주세요.');
            return;
        }

        // 기존 저장 규칙 유지: FOOD는 양수, EXERCISE는 음수
        const calories = log.type === 'EXERCISE' ? -Math.abs(caloriesInput) : Math.abs(caloriesInput);

        setIsUpdating(true);
        try {
            const res = await protectedFetch('/api/logs/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: log.id,
                    content,
                    calories,
                    protein: proteinInput,
                    category: editForm.category || null,
                }),
            });

            if (res.ok) {
                setEditingId(null);
                await fetchLogs();
                await fetchFrequent();
            } else {
                alert('수정 실패');
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Update failed:', error);
            }
        } finally {
            setIsUpdating(false);
        }
    };

    const frequentKey = (item: FrequentItem) => `${item.type}|${item.content}|${item.calories}`;

    const handleFrequentClick = async (item: FrequentItem) => {
        // 저장 중에는 다른 칩을 포함해 중복 클릭을 막습니다.
        if (frequentSavingKey !== null) return;
        setFrequentSavingKey(frequentKey(item));

        try {
            const res = await protectedFetch('/api/logs/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: item.type,
                    content: item.content,
                    calories: item.calories,
                    protein: item.protein ?? 0,
                    category: item.category ?? null,
                    recorded_date: selectedDate,
                }),
            });

            if (res.ok) {
                await fetchLogs();
                await fetchFrequent();
            } else {
                alert('기록 추가 실패');
            }
        } catch (error) {
            if ((error as Error).message !== 'VERIFICATION_REQUIRED') {
                console.error('[Dashboard] Frequent log create failed:', error);
            }
        } finally {
            setFrequentSavingKey(null);
        }
    };

    const removeItem = (index: number) => {
        if (!analyzedData) return;
        const newItems = [...analyzedData.items];
        newItems.splice(index, 1);
        setAnalyzedData({ items: newItems });
    };

    const updateCategory = (index: number, newCategory: string) => {
        if (!analyzedData) return;
        const newItems = [...analyzedData.items];
        newItems[index].category = newCategory;
        setAnalyzedData({ items: newItems });
    };

    const { totalFoodCalories, totalExerciseCalories, totalProtein } = logs.reduce(
        (acc, log) => {
            if (log.type === 'FOOD') {
                acc.totalFoodCalories += log.calories;
            } else {
                acc.totalExerciseCalories += Math.abs(log.calories);
            }
            acc.totalProtein += log.protein || 0;
            return acc;
        },
        { totalFoodCalories: 0, totalExerciseCalories: 0, totalProtein: 0 },
    );
    const totalNetCalories = totalFoodCalories - totalExerciseCalories;

    // Group logs by category for display
    const groupedLogs = React.useMemo(() => {
        const groups: Record<string, Log[]> = {
            아침: [],
            점심: [],
            저녁: [],
            간식: [],
            운동: [],
            기타: [],
        };

        logs.forEach((log) => {
            let key = '기타';
            if (log.type === 'EXERCISE') key = '운동';
            else if (log.category === 'BREAKFAST') key = '아침';
            else if (log.category === 'LUNCH') key = '점심';
            else if (log.category === 'DINNER') key = '저녁';
            else if (log.category === 'SNACK') key = '간식';
            else if (log.category === 'MORNING_EXERCISE' || log.category === 'EVENING_EXERCISE') key = '운동'; // backend might verify this

            if (!groups[key]) groups[key] = []; // Fallback
            groups[key].push(log);
        });
        return groups;
    }, [logs]);

    const CATEGORY_OPTIONS = [
        { value: 'BREAKFAST', label: '아침' },
        { value: 'LUNCH', label: '점심' },
        { value: 'DINNER', label: '저녁' },
        { value: 'SNACK', label: '간식' },
        { value: 'MORNING_EXERCISE', label: '아침 운동' },
        { value: 'EVENING_EXERCISE', label: '저녁 운동' },
        { value: 'OTHER', label: '기타' },
    ];

    const [imageError, setImageError] = useState(false);

    // ... (existing code)

    return (
        <div className="bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 transition-colors duration-300">
            {/* Header */}
            <header className="bg-white/60 dark:bg-gray-900/60 backdrop-blur-md border-b dark:border-gray-800 sticky top-0 z-50 transition-colors duration-300">
                <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        {user?.picture && !imageError ? (
                            <img
                                src={user.picture}
                                alt={user.name}
                                className="w-10 h-10 rounded-full border-2 border-primary/20"
                                onError={() => setImageError(true)}
                            />
                        ) : (
                            <div className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-bold">{user?.name?.[0] || 'U'}</div>
                        )}
                        <div>
                            <h1 className="font-bold text-lg leading-tight dark:text-white">안녕하세요, {user?.name}님</h1>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{selectedDate}</p>
                        </div>
                    </div>

                    <div className="flex gap-2 items-center">
                        <button
                            onClick={() => {
                                toggleTheme();
                            }}
                            className="p-2 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition relative z-50 cursor-pointer"
                        >
                            {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                        </button>
                        <button
                            onClick={logout}
                            className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                            title="로그아웃"
                        >
                            <LogOut className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-3 py-3 space-y-3">
                {/* View Toggle Header */}
                <div className="flex flex-col gap-3">
                    <div className="flex justify-between items-center">
                        <div className="flex bg-gray-100 dark:bg-slate-900 p-1 border border-gray-200 dark:border-slate-800">
                            <button
                                onClick={() => setViewMode('LOG')}
                                className={cn(
                                    'p-1.5 transition-all flex items-center gap-2 px-3',
                                    viewMode === 'LOG' ? 'bg-white dark:bg-slate-800 text-gray-900 dark:text-white font-medium border border-gray-200 dark:border-slate-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300',
                                )}
                            >
                                <List className="w-4 h-4" /> 기록
                            </button>
                            <button
                                onClick={() => {
                                    setViewMode('STATS');
                                    fetchStats();
                                }}
                                className={cn(
                                    'p-1.5 transition-all flex items-center gap-2 px-3',
                                    viewMode === 'STATS' ? 'bg-white dark:bg-slate-800 text-primary font-medium border border-gray-200 dark:border-slate-700 shadow-sm' : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300',
                                )}
                            >
                                <BarChart3 className="w-4 h-4" /> 통계
                            </button>
                            {user?.role === 'ADMIN' && (
                                <button
                                    onClick={() => setViewMode('ADMIN')}
                                    className={cn(
                                        'p-1.5 transition-all flex items-center gap-2 px-3',
                                        viewMode === 'ADMIN' ? 'bg-white dark:bg-slate-800 shadow text-red-500 font-medium border border-gray-200 dark:border-slate-700' : 'text-gray-400 hover:text-gray-600 dark:hover:text-slate-300',
                                    )}
                                >
                                    <ShieldAlert className="w-4 h-4" /> 관리자
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Date Selector - Only visible in LOG mode */}
                    {viewMode === 'LOG' && (
                        <div className="flex items-center gap-1 animate-in fade-in slide-in-from-top-1 duration-200">
                            <button
                                onClick={handlePrevDate}
                                className="p-1.5 text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                                title="이전 날짜"
                            >
                                <ChevronLeft className="w-6 h-6" />
                            </button>
                            <h2 className="text-xl font-extrabold dark:text-white flex items-center gap-2">
                                {new Date(selectedDate).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}

                                <button
                                    onClick={() => (document.querySelector('input[type="date"]') as HTMLInputElement)?.showPicker()}
                                    className="p-1 hover:bg-gray-100 dark:hover:bg-slate-800 text-gray-400 hover:text-primary transition-colors relative"
                                    title="날짜 선택"
                                >
                                    <Calendar className="w-5 h-5" />
                                    <input
                                        type="date"
                                        value={selectedDate}
                                        onChange={(e) => setSelectedDate(e.target.value)}
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                    />
                                </button>
                            </h2>
                            <button
                                onClick={handleNextDate}
                                disabled={selectedDate >= new Date().toISOString().split('T')[0]}
                                className="p-1.5 text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors disabled:opacity-20 disabled:cursor-not-allowed"
                                title="다음 날짜"
                            >
                                <ChevronRight className="w-6 h-6" />
                            </button>
                        </div>
                    )}
                </div>

                {/* Daily Summary Compact Grid */}
                {/* Daily Summary Compact Grid - Only visible in LOG mode */}
                {viewMode === 'LOG' && (
                    <div className="grid grid-cols-4 gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
                        <Card className="bg-white dark:bg-slate-900/50 border-none shadow-none p-2 flex flex-col items-center justify-center text-center ring-1 ring-gray-100 dark:ring-slate-800">
                            <span className="text-[10px] text-gray-500 dark:text-slate-400 font-medium mb-1">섭취</span>
                            <span className="text-base font-bold text-gray-900 dark:text-white">
                                {Math.round(totalFoodCalories)} <span className="text-xs font-normal text-gray-500">kcal</span>
                            </span>
                        </Card>
                        <Card className="bg-white dark:bg-slate-900/50 border-none shadow-none p-2 flex flex-col items-center justify-center text-center ring-1 ring-gray-100 dark:ring-slate-800">
                            <span className="text-[10px] text-gray-500 dark:text-slate-400 font-medium mb-1">운동</span>
                            <span className="text-base font-bold text-gray-900 dark:text-white">
                                -{Math.round(totalExerciseCalories)} <span className="text-xs font-normal text-gray-500">kcal</span>
                            </span>
                        </Card>
                        <Card className="col-span-1 bg-blue-600 dark:bg-blue-500/10 text-white dark:text-blue-400 border-none dark:border dark:border-blue-500/20 shadow-none p-2 flex flex-col items-center justify-center text-center">
                            <span className="text-[10px] text-blue-100 dark:text-blue-400/70 font-medium mb-1">순칼로리</span>
                            <span className="text-base font-bold">
                                {Math.round(totalNetCalories)} <span className="text-xs font-normal opacity-70">kcal</span>
                            </span>
                        </Card>
                        <Card className="bg-emerald-600 dark:bg-emerald-500/10 text-white dark:text-emerald-400 border-none dark:border dark:border-emerald-500/20 shadow-none p-2 flex flex-col items-center justify-center text-center">
                            <span className="text-[10px] text-emerald-100 dark:text-emerald-400/70 font-medium mb-1">단백질</span>
                            <span className="text-base font-bold">{Math.round(totalProtein)}g</span>
                        </Card>
                    </div>
                )}

                {viewMode !== 'ADMIN' && inputsViewMode && (
                    <div className="space-y-6">
                        {/* Frequent Menu Chips */}
                        {frequentItems.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-200">
                                <span className="flex items-center gap-1 text-[11px] font-bold text-gray-500 dark:text-slate-400 mr-1">
                                    <Clock className="w-3.5 h-3.5" /> 자주 먹는 메뉴
                                </span>
                                {frequentItems.map((item) => {
                                    const key = frequentKey(item);
                                    const isChipSaving = frequentSavingKey === key;
                                    return (
                                        <button
                                            key={key}
                                            onClick={() => handleFrequentClick(item)}
                                            disabled={frequentSavingKey !== null}
                                            className={cn(
                                                'flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border transition-all disabled:opacity-50 disabled:cursor-not-allowed',
                                                item.type === 'FOOD'
                                                    ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/50 text-orange-700 dark:text-orange-300 hover:border-orange-400'
                                                    : 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/50 text-purple-700 dark:text-purple-300 hover:border-purple-400',
                                            )}
                                            title={`${item.content} · ${Math.abs(item.calories)} kcal · ${item.use_count}회 기록`}
                                        >
                                            {isChipSaving ? (
                                                <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-current" />
                                            ) : (
                                                <Plus className="w-3 h-3" />
                                            )}
                                            <span className="truncate max-w-[8rem]">{item.content}</span>
                                            <span className="text-[10px] opacity-70">{Math.abs(item.calories)}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Input Mode Toggle */}
                        <div className="flex justify-center mb-2">
                            <div className="bg-gray-100 dark:bg-slate-900 p-1 flex text-sm font-medium border border-gray-200 dark:border-slate-800">
                                <button
                                    onClick={() => setInputMode('BULK')}
                                    className={cn(
                                        'px-4 py-1.5 transition-all flex items-center gap-2',
                                        inputMode === 'BULK' ? 'bg-white dark:bg-slate-800 text-primary border border-gray-200 dark:border-slate-700 shadow-sm' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-white',
                                    )}
                                >
                                    <List className="w-4 h-4" /> 간편 입력 (한번에)
                                </button>
                                <button
                                    onClick={() => setInputMode('STRUCTURED')}
                                    className={cn(
                                        'px-4 py-1.5 transition-all flex items-center gap-2',
                                        inputMode === 'STRUCTURED' ? 'bg-white dark:bg-slate-800 text-primary border border-gray-200 dark:border-slate-700 shadow-sm' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-white',
                                    )}
                                >
                                    <Utensils className="w-4 h-4" /> 상세 입력 (나눠서)
                                </button>
                            </div>
                        </div>

                        {inputMode === 'BULK' ? (
                            <Card className="border-gray-200 dark:border-gray-800 shadow-none p-0 overflow-hidden dark:bg-gray-900">
                                <div className="p-4 bg-gray-50 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-800 text-sm text-gray-600 dark:text-gray-400">
                                    💡 하루 동안 먹은 음식과 운동을 자유롭게 적어주세요. AI가 알아서 분류해줍니다. 사진을 첨부하거나 입력창에 붙여넣기(Ctrl+V)하면 사진 속 음식도 분석합니다.
                                </div>
                                <div
                                    onPaste={handlePaste}
                                    className="p-4"
                                >
                                    <textarea
                                        value={inputs.bulk}
                                        onChange={(e) => {
                                            handleInputChange('bulk', e.target.value);
                                            e.target.style.height = 'auto';
                                            e.target.style.height = e.target.scrollHeight + 'px';
                                        }}
                                        rows={2}
                                        onKeyDown={handleTextareaKeyDown}
                                        ref={bulkInputRef}
                                        placeholder={`아침: 사과 1개, 계란 2개\n점심: 김치찌개\n저녁 운동: 런닝 30분\n...`}
                                        className="w-full min-h-[3.5rem] resize-none border-none focus:ring-0 bg-transparent text-sm placeholder:text-gray-400 dark:text-white dark:placeholder:text-gray-600 overflow-hidden"
                                    />

                                    {/* 사진 첨부: 브라우저에서 1024px·JPEG 0.82로 줄여 미리보기로 보관 */}
                                    <div className="mt-2 flex items-center gap-2">
                                        <input
                                            ref={photoInputRef}
                                            type="file"
                                            accept="image/*"
                                            onChange={handlePhotoSelect}
                                            className="hidden"
                                        />
                                        {photo && (
                                            <div className="flex items-center gap-2 border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 p-1">
                                                <img
                                                    src={photo.dataUrl}
                                                    alt="첨부한 음식 사진"
                                                    className="w-14 h-14 object-cover"
                                                />
                                                <button
                                                    onClick={removePhoto}
                                                    className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                                                    title="사진 제거"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => photoInputRef.current?.click()}
                                            disabled={isPhotoProcessing}
                                            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-primary hover:text-primary disabled:opacity-50 transition-colors"
                                            title="음식 사진 첨부 (AI가 사진을 분석합니다)"
                                        >
                                            {isPhotoProcessing ? (
                                                <span className="animate-spin rounded-full h-4 w-4 border-b-2 border-current" />
                                            ) : (
                                                <ImagePlus className="w-4 h-4" />
                                            )}
                                            {photo ? '사진 변경' : '사진 첨부'}
                                        </button>
                                    </div>
                                </div>
                                <div className="p-3 bg-gray-50 dark:bg-gray-800/50 flex justify-end">
                                    <Button
                                        onClick={handleAnalyze}
                                        disabled={!hasAnyInput || isAnalyzing}
                                        className="px-6 py-2 bg-gray-900 hover:bg-black text-white dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200 transition-all text-sm font-bold"
                                    >
                                        {isAnalyzing ? (
                                            <>
                                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                                                분석 중...
                                            </>
                                        ) : (
                                            <>
                                                <Send className="w-4 h-4 mr-2" /> 분석 및 저장
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </Card>
                        ) : (
                            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                                {/* Food Section */}
                                <Card className="border-gray-200 dark:border-gray-800 shadow-none p-5 dark:bg-gray-900">
                                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-gray-800 dark:text-gray-100">
                                        <div className="bg-orange-100 dark:bg-orange-900/50 p-1.5 text-orange-600 dark:text-orange-400">
                                            <Utensils className="w-5 h-5" />
                                        </div>
                                        식단 기록
                                    </h3>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        {[
                                            { id: 'breakfast', label: '아침', placeholder: '사과 1개, 계란 2개...' },
                                            { id: 'lunch', label: '점심', placeholder: '김치찌개, 공기밥 1개...' },
                                            { id: 'dinner', label: '저녁', placeholder: '닭가슴살 샐러드...' },
                                            { id: 'snack', label: '간식', placeholder: '프로틴 쉐이크, 아몬드...' },
                                        ].map((field) => (
                                            <div
                                                key={field.id}
                                                className="space-y-1"
                                            >
                                                <label className="text-sm font-medium text-gray-600 dark:text-gray-400 ml-1">{field.label}</label>
                                                <textarea
                                                    value={inputs[field.id as keyof typeof inputs]}
                                                    onChange={(e) => {
                                                        handleInputChange(field.id, e.target.value);
                                                        e.target.style.height = 'auto';
                                                        e.target.style.height = e.target.scrollHeight + 'px';
                                                    }}
                                                    rows={2}
                                                    onKeyDown={handleTextareaKeyDown}
                                                    placeholder={field.placeholder}
                                                    className="w-full min-h-[3rem] p-2 bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-orange-500 dark:focus:border-orange-500 transition-all resize-none text-sm overflow-hidden border"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </Card>

                                {/* Exercise Section */}
                                <Card className="border-gray-200 dark:border-gray-800 shadow-none p-5 dark:bg-gray-900">
                                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-gray-800 dark:text-gray-100">
                                        <div className="bg-purple-100 dark:bg-purple-900/50 p-1.5 text-purple-600 dark:text-purple-400">
                                            <Activity className="w-5 h-5" />
                                        </div>
                                        운동 기록
                                    </h3>
                                    <div className="grid gap-4 md:grid-cols-2">
                                        {[
                                            { id: 'morningExercise', label: '아침 운동', placeholder: '조깅 30분, 스트레칭...' },
                                            { id: 'eveningExercise', label: '저녁 운동', placeholder: '웨이트 50분, 런닝머신 20분...' },
                                        ].map((field) => (
                                            <div
                                                key={field.id}
                                                className="space-y-1"
                                            >
                                                <label className="text-sm font-medium text-gray-600 dark:text-gray-400 ml-1">{field.label}</label>
                                                <textarea
                                                    value={inputs[field.id as keyof typeof inputs]}
                                                    onChange={(e) => {
                                                        handleInputChange(field.id, e.target.value);
                                                        e.target.style.height = 'auto';
                                                        e.target.style.height = e.target.scrollHeight + 'px';
                                                    }}
                                                    rows={2}
                                                    placeholder={field.placeholder}
                                                    className="w-full min-h-[3rem] p-2 bg-gray-50 dark:bg-gray-800 border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-purple-500 dark:focus:border-purple-500 transition-all resize-none text-sm overflow-hidden border"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </Card>

                                <div className="flex justify-end pt-2">
                                    <Button
                                        onClick={handleAnalyze}
                                        disabled={!hasAnyInput || isAnalyzing}
                                        className="w-full md:w-auto px-8 py-3 bg-gray-900 hover:bg-black text-white dark:bg-blue-600 dark:text-white dark:hover:bg-blue-700 transition-all text-base font-bold shadow-none"
                                    >
                                        {isAnalyzing ? (
                                            <>
                                                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current mr-3"></div>
                                                분석 및 저장 중...
                                            </>
                                        ) : (
                                            <>
                                                <Send className="w-5 h-5 mr-2" /> 기록 분석 및 저장
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {analyzedData && analyzedData.items && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                        <div className="bg-white dark:bg-gray-900 shadow-2xl max-w-lg w-full max-h-[80vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 border border-gray-200 dark:border-gray-700">
                            <div className="p-5 border-b dark:border-gray-800 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
                                <h3 className="font-bold text-lg dark:text-white">분석 결과 ({analyzedData.items.length}개 항목)</h3>
                                <button
                                    onClick={() => setAnalyzedData(null)}
                                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                                    title="닫기"
                                    aria-label="닫기"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-4 overflow-y-auto space-y-3 flex-1">
                                {analyzedData.items.map((item, idx) => (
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
                                                onChange={(e) => updateCategory(idx, e.target.value)}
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
                                                onClick={() => removeItem(idx)}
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
                                    onClick={() => setAnalyzedData(null)}
                                    className="flex-1 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700 h-12 text-base"
                                >
                                    취소
                                </Button>
                                <Button
                                    onClick={handleSave}
                                    isLoading={isSaving}
                                    className="flex-[2] bg-green-600 hover:bg-green-700 text-white h-12 text-base shadow-green-600/20 shadow-lg"
                                >
                                    <CheckCircle className="w-5 h-5 mr-2" /> 모두 저장하기
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* 기록 사진 라이트박스 */}
                {lightboxLog && lightboxLog.image_key && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => setLightboxLog(null)}
                    >
                        <div
                            className="relative w-full max-w-2xl flex flex-col items-center"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <img
                                src={`/api/images/view?key=${encodeURIComponent(lightboxLog.image_key)}`}
                                alt={lightboxLog.content}
                                className="max-h-[75vh] w-auto max-w-full object-contain bg-black"
                            />
                            <div className="mt-3 text-center text-white">
                                <p className="font-bold">{lightboxLog.content}</p>
                                <p className="text-xs text-gray-300 mt-1">
                                    {lightboxLog.recorded_date} · {formatTime(lightboxLog.created_at)} · {lightboxLog.calories} Kcal · {lightboxLog.protein}g 단백질
                                </p>
                            </div>
                            <button
                                onClick={() => setLightboxLog(null)}
                                className="absolute -top-2 -right-2 p-2 bg-white text-gray-900 hover:bg-gray-200 transition-colors"
                                title="닫기"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Content Area */}
                {viewMode === 'ADMIN' ? (
                    <AdminDashboard />
                ) : viewMode === 'STATS' ? (
                    <div className="animate-in fade-in duration-300">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="font-bold text-gray-900 dark:text-white text-lg flex items-center gap-2">칼로리 추세</h2>
                            <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-none border border-gray-200 dark:border-gray-700">
                                {(['7', '30', 'ALL'] as const).map((r) => (
                                    <button
                                        key={r}
                                        onClick={() => setStatsRange(r)}
                                        className={cn(
                                            'px-3 py-1 text-xs font-medium transition-all',
                                            statsRange === r ? 'bg-white dark:bg-gray-700 text-primary border border-gray-200 dark:border-gray-600 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300',
                                        )}
                                    >
                                        {r === 'ALL' ? '전체' : `${r}일`}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <StatsChart
                            data={statsData}
                            isDarkMode={theme === 'dark'}
                        />
                        <div className="mt-4">
                            <StatsTable data={statsData} />
                        </div>

                        <div className="mt-6 bg-blue-50 dark:bg-blue-900/20 p-4 text-sm text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800">
                            <p>💡 팁: 음식의 양(g, 개수)을 구체적으로 적을수록 AI가 더 정확하게 분석합니다.</p>
                        </div>
                    </div>
                ) : (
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
                                                                    onChange={(e) => setEditForm((prev) => ({ ...prev, content: e.target.value }))}
                                                                    className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                                />
                                                            </div>
                                                            <div className="space-y-0.5">
                                                                <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">칼로리 (kcal)</label>
                                                                <input
                                                                    type="number"
                                                                    inputMode="numeric"
                                                                    value={editForm.calories}
                                                                    onChange={(e) => setEditForm((prev) => ({ ...prev, calories: e.target.value }))}
                                                                    className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                                />
                                                            </div>
                                                            <div className="space-y-0.5">
                                                                <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">단백질 (g)</label>
                                                                <input
                                                                    type="number"
                                                                    inputMode="decimal"
                                                                    value={editForm.protein}
                                                                    onChange={(e) => setEditForm((prev) => ({ ...prev, protein: e.target.value }))}
                                                                    className="w-full p-2 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 focus:ring-0 focus:border-primary text-sm dark:text-white"
                                                                />
                                                            </div>
                                                            <div className="col-span-2 space-y-0.5">
                                                                <label className="text-[10px] font-medium text-gray-500 dark:text-slate-400 ml-1">구분</label>
                                                                <select
                                                                    value={editForm.category}
                                                                    onChange={(e) => setEditForm((prev) => ({ ...prev, category: e.target.value }))}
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
                                                                onClick={cancelEdit}
                                                                className="px-3 py-1.5 text-xs font-bold border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                                                            >
                                                                취소
                                                            </button>
                                                            <button
                                                                onClick={() => handleUpdate(log)}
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
                                                                    onClick={() => setLightboxLog(log)}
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
                                                                onClick={() => startEdit(log)}
                                                                className="p-1.5 text-gray-300 hover:text-primary transition-colors opacity-0 group-hover:opacity-100"
                                                                title="수정"
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDelete(log.id)}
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
                )}
            </main>
        </div>
    );
};
