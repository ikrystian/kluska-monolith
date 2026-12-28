import React from 'react';
import { Label } from '@/components/ui/label';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FormFieldWithValidationProps {
    label: string;
    error?: string;
    required?: boolean;
    hint?: string;
    children: React.ReactNode;
    className?: string;
}

export function FormFieldWithValidation({
    label,
    error,
    required,
    hint,
    children,
    className
}: FormFieldWithValidationProps) {
    const showError = !!error;

    return (
        <div className={cn("space-y-1.5", className)}>
            <Label className={cn(showError && "text-destructive")}>
                {label}
                {required && <span className="text-destructive ml-1">*</span>}
            </Label>
            {children}
            {hint && !showError && (
                <p className="text-xs text-muted-foreground">{hint}</p>
            )}
            {showError && (
                <p className="text-xs text-destructive flex items-center gap-1 animate-in slide-in-from-top-1 fade-in duration-200">
                    <AlertCircle className="h-3 w-3" />
                    {error}
                </p>
            )}
        </div>
    );
}
