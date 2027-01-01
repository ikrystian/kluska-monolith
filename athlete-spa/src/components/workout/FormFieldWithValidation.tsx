import React from 'react';
import { Label } from '@/components/ui/label';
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
                <p className="text-xs font-medium text-destructive">
                              {error}
                </p>
            )}
        </div>
    );
}
