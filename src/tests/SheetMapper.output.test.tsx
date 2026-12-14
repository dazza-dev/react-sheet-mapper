// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SheetMapper } from '../components/SheetMapper';
import type { SheetMapperProps } from '../components/SheetMapper';
import type { SchemaField, ParsedColumn, MappingOutput } from '../types';
import { pickFile, confirm } from './dom';

vi.mock('../utils/parseFile', () => ({ parseFile: vi.fn() }));
import { parseFile } from '../utils/parseFile';
const mockParseFile = vi.mocked(parseFile);

const fields: SchemaField[] = [
    { key: 'name', label: 'Name', requireColumn: true },
    { key: 'email', label: 'Email', requireColumn: true },
];

// index 1 is missing on purpose: an entirely empty column that parseFile dropped.
const parsedColumns: ParsedColumn[] = [
    { index: 0, name: 'Name', data: ['Ana', 'Luis'] },
    { index: 2, name: 'Email', data: ['ana@test.com', 'luis@test.com'] },
];

const csvFile = new File(['x'], 'test.csv', { type: 'text/csv' });

async function mountAndLoad(props: Partial<SheetMapperProps> = {}) {
    const onMapped = vi.fn();
    const onError = vi.fn();
    const { container } = render(<SheetMapper fields={fields} onMapped={onMapped} onError={onError} {...props} />);
    mockParseFile.mockResolvedValueOnce(parsedColumns.map((c) => ({ ...c, data: [...c.data] })));
    await pickFile(container, csvFile);
    return { container, onMapped, onError };
}

beforeEach(() => mockParseFile.mockReset());
afterEach(cleanup);

describe('SheetMapper — output prop', () => {
    it("passes { file, mapping, hasHeaders } when output is 'mapping'", async () => {
        const { container, onMapped } = await mountAndLoad({ output: 'mapping' });
        await confirm(container);

        const payload = onMapped.mock.calls[0][0] as MappingOutput;
        expect(Array.isArray(payload)).toBe(false);
        expect(payload.file).toBe(csvFile);
        expect(payload.hasHeaders).toBe(true);
        expect(payload.mapping).toEqual({ 0: 'name', 2: 'email' });
    });

    it("ignores transform when output is 'mapping'", async () => {
        const transform = vi.fn((row: Record<string, string>) => row);
        const { container } = await mountAndLoad({ output: 'mapping', transform });
        await confirm(container);

        expect(transform).not.toHaveBeenCalled();
    });

    it("still passes MappedResult[] with the default output ('rows')", async () => {
        const { container, onMapped } = await mountAndLoad();
        await confirm(container);

        const mapped = onMapped.mock.calls[0][0] as unknown[];
        expect(Array.isArray(mapped)).toBe(true);
        expect(mapped).toHaveLength(2);
        expect(mapped[0]).toMatchObject({ field: 'name', columnName: 'Name' });
    });

    it("calls onError instead of onMapped when the mapping is incomplete, even with output 'mapping'", async () => {
        const { container, onMapped, onError } = await mountAndLoad({
            fields: [...fields, { key: 'phone', label: 'Phone', requireColumn: true }],
            output: 'mapping',
        });
        await confirm(container);

        expect(onMapped).not.toHaveBeenCalled();
        expect(onError.mock.calls[0][0]).toMatchObject({ code: 'MISSING_REQUIRED_FIELDS' });
    });
});
