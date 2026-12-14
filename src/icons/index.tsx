import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

const base = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
} as const;

const rounded = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Cloud upload icon shown in the empty dropzone. */
export function IconUpload(props: IconProps) {
    return (
        <svg {...base} strokeWidth={1.5} {...rounded} {...props}>
            <polyline points="16 16 12 12 8 16" />
            <line x1="12" y1="12" x2="12" y2="21" />
            <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
        </svg>
    );
}

/** File document icon shown when a file is loaded. */
export function IconFile(props: IconProps) {
    return (
        <svg {...base} strokeWidth={1.5} {...rounded} {...props}>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
        </svg>
    );
}

/** Checkmark icon for assigned columns and the confirm button. */
export function IconCheck(props: IconProps) {
    return (
        <svg {...base} strokeWidth={2.5} {...rounded} {...props}>
            <polyline points="20 6 9 17 4 12" />
        </svg>
    );
}

/** Crossed-circle icon for ignored columns. */
export function IconBan(props: IconProps) {
    return (
        <svg {...base} strokeWidth={2} {...rounded} {...props}>
            <circle cx="12" cy="12" r="10" />
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        </svg>
    );
}

/** Info-circle icon for unassigned columns. */
export function IconAlert(props: IconProps) {
    return (
        <svg {...base} strokeWidth={2} {...rounded} {...props}>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
    );
}

/** Spinner icon shown while parsing the file. */
export function IconSpinner(props: IconProps) {
    return (
        <svg {...base} strokeWidth={2} {...props}>
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
    );
}
