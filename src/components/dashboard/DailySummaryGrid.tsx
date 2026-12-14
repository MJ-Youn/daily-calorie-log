import React from 'react';
import { Card } from '../ui';

interface DailySummaryGridProps {
    totalFoodCalories: number;
    totalExerciseCalories: number;
    totalNetCalories: number;
    totalProtein: number;
}

export const DailySummaryGrid: React.FC<DailySummaryGridProps> = ({
    totalFoodCalories,
    totalExerciseCalories,
    totalNetCalories,
    totalProtein,
}) => {
    return (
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
    );
};
