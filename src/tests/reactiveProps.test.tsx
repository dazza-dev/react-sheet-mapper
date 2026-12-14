// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SheetMapper } from '../components/SheetMapper';
import type { SheetMapperProps } from '../components/SheetMapper';
import type { MatcherFn, SchemaField, ParsedColumn } from '../types';
import { pickFile, cardLabels } from './dom';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const fields: SchemaField[] = [
    { key: 'email', label: 'Email' },
    { key: 'name', label: 'Name' },
];

const columns: ParsedColumn[] = [
    { index: 0, name: 'Email', data: ['a@a.com', 'b@b.com', 'c@c.com', 'd@d.com', 'e@e.com'] },
    { index: 1, name: 'Name', data: ['Ana', 'Luis', 'Sofía', 'Elias', 'Nadia'] },
];

function csv() {
    return new File(['x'], 'a.csv', { type: 'text/csv' });
}

/** Mounts with `before`, re-renders with `after`, then loads a file. */
async function changeThenLoad(before: Partial<SheetMapperProps>, after: Partial<SheetMapperProps>) {
    const { container, rerender } = render(<SheetMapper fields={fields} {...before} />);
    rerender(<SheetMapper fields={fields} {...after} />);
    mockParseFile.mockResolvedValueOnce(columns.map((c) => ({ ...c, data: [...c.data] })));
    await pickFile(container, csv());
    return container;
}

describe('props that reach the hook stay live', () => {
    beforeEach(() => mockParseFile.mockReset());
    afterEach(cleanup);

    it('picks up a `matcher` swapped after mount', async () => {
        const swapped: MatcherFn = () => new Map([[0, 'name'], [1, 'email']]);
        const container = await changeThenLoad({ matcher: undefined }, { matcher: swapped });

        expect(cardLabels(container)).toEqual(['Email — Name', 'Name — Email']);
    });

    it('picks up `previewRows` changed after mount', async () => {
        const container = await changeThenLoad({ previewRows: 2 }, { previewRows: 5 });

        expect(container.querySelector('.rsm-card')!.querySelectorAll('.rsm-card__cell')).toHaveLength(5);
    });

    it('picks up `defaultHasHeaders` changed after mount', async () => {
        const container = await changeThenLoad({ defaultHasHeaders: true }, { defaultHasHeaders: false });

        expect(container.querySelector('.rsm__toolbar [aria-pressed]')!.getAttribute('aria-pressed')).toBe('false');
    });

    it('picks up `autoIgnore` changed after mount', async () => {
        const matcher = () => new Map();
        const container = await changeThenLoad({ autoIgnore: false, matcher }, { autoIgnore: true, matcher });

        expect(cardLabels(container)).toEqual(['Email — Ignored', 'Name — Ignored']);
    });
});
