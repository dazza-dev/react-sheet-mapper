// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SheetMapper } from '../components/SheetMapper';
import type { SheetMapperProps } from '../components/SheetMapper';
import type { SchemaField, ParsedColumn } from '../types';
import { pickFile, confirm } from './dom';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const fields: SchemaField[] = [
    { key: 'name',  label: 'Name',  requireColumn: true },
    { key: 'email', label: 'Email', requireColumn: true },
];

const parsedColumns: ParsedColumn[] = [
    { index: 0, name: 'Name',  data: ['Ana', 'Luis', 'Maria'] },
    { index: 1, name: 'Email', data: ['ana@test.com', 'luis@test.com', 'maria@test.com'] },
];

async function mountAndConfirm(props: Partial<SheetMapperProps> = {}) {
    const onMapped = vi.fn();
    const { container } = render(<SheetMapper fields={fields} onMapped={onMapped} {...props} />);
    mockParseFile.mockResolvedValueOnce(parsedColumns);
    await pickFile(container, new File(['x'], 'test.csv'));
    await confirm(container);
    return onMapped;
}

beforeEach(() => mockParseFile.mockReset());
afterEach(cleanup);

describe('SheetMapper — transform prop', () => {
    it('passes row-oriented data when transform is provided', async () => {
        const transform = (row: Record<string, string>) => ({
            fullName: row.name,
            mail: row.email,
        });
        const onMapped = await mountAndConfirm({ transform });

        expect(onMapped).toHaveBeenCalled();
        expect(onMapped.mock.calls[0][0]).toEqual([
            { fullName: 'Ana',   mail: 'ana@test.com' },
            { fullName: 'Luis',  mail: 'luis@test.com' },
            { fullName: 'Maria', mail: 'maria@test.com' },
        ]);
    });

    it('filters out rows where transform returns null', async () => {
        const transform = (row: Record<string, string>) =>
            row.name !== 'Luis' ? row : null;
        const onMapped = await mountAndConfirm({ transform });

        const mapped = onMapped.mock.calls[0][0] as Record<string, string>[];
        expect(mapped).toHaveLength(2);
        expect(mapped[0].name).toBe('Ana');
        expect(mapped[1].name).toBe('Maria');
    });

    it('passes MappedResult[] when no transform is provided', async () => {
        const onMapped = await mountAndConfirm();

        const mapped = onMapped.mock.calls[0][0] as unknown[];
        expect(mapped).toHaveLength(2);
        expect(mapped[0]).toMatchObject({ field: 'name', columnName: 'Name' });
    });
});
