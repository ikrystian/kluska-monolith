import type { Config } from 'tailwindcss';

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px',
      },
    },
    extend: {
      // Jedna rodzina w trzech szerokościach (Archivo) i szeryfowa kursywa do
      // leadów. `font-display`, `font-label` i `font-deck` ustawiają też
      // szerokość kroju, dlatego są zdefiniowane w globals.css (@utility).
      fontFamily: {
        body: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        headline: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        code: ['monospace'],
      },
      fontWeight: {
        normal: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
        extrabold: '800',
        black: '900',
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        brand: 'hsl(var(--brand))',
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        volt: {
          DEFAULT: 'hsl(var(--volt))',
          foreground: 'hsl(var(--volt-foreground))',
        },
        lime: {
          DEFAULT: 'hsl(var(--lime))',
          foreground: 'hsl(var(--lime-foreground))',
        },
        strength: 'hsl(var(--strength))',
        run: 'hsl(var(--run))',
        ride: {
          DEFAULT: 'hsl(var(--ride))',
          foreground: 'hsl(var(--ride-foreground))',
        },
        food: {
          DEFAULT: 'hsl(var(--food))',
          foreground: 'hsl(var(--food-foreground))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
        },
        gold: 'hsl(var(--gold))',
        silver: 'hsl(var(--silver))',
        bronze: 'hsl(var(--bronze))',
        social: 'hsl(var(--social))',
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
      },
      boxShadow: {
        lifted: '0 12px 32px -12px hsl(30 20% 2% / 0.55)',
      },
      // Ciasna skala: zdjęcia i kafle mają 12 px, kontrolki 8 px. Okrągłe
      // zostają tylko pigułki (przyciski, filtry) i awatary: `rounded-full`.
      borderRadius: {
        sm: '4px',
        md: '6px',
        lg: 'var(--radius)',
        xl: 'var(--radius)',
        '2xl': '0.75rem',
        '3xl': '1rem',
      },
      keyframes: {
        'accordion-down': {
          from: {
            height: '0',
          },
          to: {
            height: 'var(--radix-accordion-content-height)',
          },
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)',
          },
          to: {
            height: '0',
          },
        },
        'slide-in-up': {
          from: {
            opacity: '0',
            transform: 'translateY(10px)',
          },
          to: {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
        'fade-in': {
          from: {
            opacity: '0',
          },
          to: {
            opacity: '1',
          },
        },
      },
      // Zasady ruchu: ease-out, 200–300 ms (zob. sekcję "Ruch" w globals.css).
      animation: {
        'accordion-down': 'accordion-down 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        'accordion-up': 'accordion-up 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-in-up': 'slide-in-up 250ms cubic-bezier(0.22, 1, 0.36, 1)',
        'fade-in': 'fade-in 250ms cubic-bezier(0.22, 1, 0.36, 1)',
      },
      // Domyślny czas animate-in / animate-out (tailwindcss-animate).
      animationDuration: {
        DEFAULT: '200ms',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;
