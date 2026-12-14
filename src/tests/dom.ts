import { act, fireEvent } from '@testing-library/react';

/** Lets pending promises (mocked parsing, async validators) settle inside act. */
export async function flush(): Promise<void> {
    await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
    });
}

/** Picks a file through the dropzone's hidden input and waits for parsing. */
export async function pickFile(container: HTMLElement, file: File): Promise<void> {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    await act(async () => {
        fireEvent.change(input, { target: { files: [file] } });
    });
    await flush();
}

/** Clicks the confirm button and waits for validation. */
export async function confirm(container: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(container.querySelector('.rsm__footer .rsm-btn--primary')!);
    });
    await flush();
}

/** Accessible names of the column cards, e.g. "Email — Email" or "Name — Ignored". */
export function cardLabels(container: HTMLElement): string[] {
    return [...container.querySelectorAll('.rsm-card')].map((c) => c.getAttribute('aria-label') ?? '');
}
