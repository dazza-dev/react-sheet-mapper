// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { ColumnCard } from '../components/ColumnCard';
import { getMessages } from '../i18n';
import type { ColumnState, SchemaField } from '../types';

afterEach(cleanup);

const messages = getMessages('en');

const fields: SchemaField[] = [
    { key: 'name',  label: 'Full Name', requireColumn: true },
    { key: 'email', label: 'Email',     requireColumn: true },
    { key: 'phone', label: 'Phone' },
];

function col(overrides: Partial<ColumnState> = {}): ColumnState {
    return {
        index: 0,
        name: 'Name',
        assignedKey: null,
        data: ['Ana', 'Luis'],
        previewData: ['Ana', 'Luis'],
        ...overrides,
    };
}

function mountCard(columnOverrides: Partial<ColumnState> = {}, takenKeys: string[] = []) {
    const onAssign = vi.fn();
    const onIgnore = vi.fn();
    const onClear = vi.fn();
    const { container } = render(
        <ColumnCard
            column={col(columnOverrides)}
            index={0}
            fields={fields}
            takenKeys={new Set(takenKeys)}
            messages={messages}
            onAssign={onAssign}
            onIgnore={onIgnore}
            onClear={onClear}
        />,
    );
    return { container, onAssign, onIgnore, onClear };
}

describe('ColumnCard — states', () => {
    it('shows unassigned status when assignedKey is null', () => {
        const { container } = mountCard({ assignedKey: null });
        expect(container.textContent).toContain(messages.columns.unassigned);
        expect(container.querySelector('.rsm-card--unassigned')).not.toBeNull();
    });

    it('shows assigned status with field label', () => {
        const { container } = mountCard({ assignedKey: 'name' });
        expect(container.textContent).toContain('Full Name');
        expect(container.querySelector('.rsm-card--assigned')).not.toBeNull();
    });

    it('shows ignored status', () => {
        const { container } = mountCard({ assignedKey: 'ignore' });
        expect(container.textContent).toContain(messages.columns.ignored);
        expect(container.querySelector('.rsm-card--ignored')).not.toBeNull();
    });

    it('renders the column name', () => {
        const { container } = mountCard({ name: 'Customer Email' });
        expect(container.textContent).toContain('Customer Email');
    });

    it('renders preview data rows', () => {
        const { container } = mountCard({ previewData: ['Ana', 'Luis'] });
        expect(container.textContent).toContain('Ana');
        expect(container.textContent).toContain('Luis');
    });
});

describe('ColumnCard — select field', () => {
    it('shows the select only when unassigned', () => {
        const unassigned = mountCard({ assignedKey: null });
        expect(unassigned.container.querySelector('select')).not.toBeNull();
        cleanup();

        const assigned = mountCard({ assignedKey: 'name' });
        expect(assigned.container.querySelector('select')).toBeNull();
    });

    it('label is associated with select via for/id', () => {
        const { container } = mountCard({ assignedKey: null });
        const labelFor = container.querySelector('label')!.getAttribute('for');
        const selectId = container.querySelector('select')!.getAttribute('id');
        expect(labelFor).toBe('rsm-select-0');
        expect(selectId).toBe('rsm-select-0');
    });

    it('excludes fields already taken by other columns', () => {
        const { container } = mountCard({ assignedKey: null }, ['email']);
        const options = [...container.querySelectorAll('select option')].map((o) => o.getAttribute('value'));
        expect(options).not.toContain('email');
        expect(options).toContain('name');
    });

    it('calls onAssign when a field is selected', () => {
        const { container, onAssign } = mountCard({ assignedKey: null });
        fireEvent.change(container.querySelector('select')!, { target: { value: 'name' } });
        expect(onAssign).toHaveBeenCalledWith('name');
    });

    it('calls onIgnore when ignore option is selected', () => {
        const { container, onIgnore } = mountCard({ assignedKey: null });
        fireEvent.change(container.querySelector('select')!, { target: { value: 'ignore' } });
        expect(onIgnore).toHaveBeenCalled();
    });
});

describe('ColumnCard — actions', () => {
    it('calls onClear when change link is clicked on an assigned column', () => {
        const { container, onClear } = mountCard({ assignedKey: 'name' });
        fireEvent.click(container.querySelector('.rsm-card__change-link')!);
        expect(onClear).toHaveBeenCalled();
    });

    it('calls onClear when change link is clicked on an ignored column', () => {
        const { container, onClear } = mountCard({ assignedKey: 'ignore' });
        fireEvent.click(container.querySelector('.rsm-card__change-link')!);
        expect(onClear).toHaveBeenCalled();
    });

    it('calls onIgnore when ignore link is clicked', () => {
        const { container, onIgnore } = mountCard({ assignedKey: null });
        fireEvent.click(container.querySelector('.rsm-card__ignore-link')!);
        expect(onIgnore).toHaveBeenCalled();
    });
});
