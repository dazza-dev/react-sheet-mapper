import type { ChangeEvent, ReactNode } from 'react';
import type { ColumnState, SchemaField, Messages, Icons } from '../types';
import { IconAlert, IconBan, IconCheck } from '../icons';

/** Props passed to a custom column header renderer. */
export interface ColumnHeaderRenderProps {
    column: ColumnState;
    /** The schema field assigned to the column, or null when unassigned or ignored. */
    field: SchemaField | null;
    clear: () => void;
}

/** Props passed to a custom column field selector renderer. */
export interface ColumnSelectRenderProps {
    column: ColumnState;
    /** Every schema field, unfiltered. */
    fields: SchemaField[];
    onAssign: (key: string) => void;
    onIgnore: () => void;
}

export interface ColumnCardProps {
    column: ColumnState;
    index: number;
    fields: SchemaField[];
    takenKeys: Set<string>;
    messages: Messages;
    icons?: Icons;
    onAssign?: (fieldKey: string) => void;
    onIgnore?: () => void;
    onClear?: () => void;
    renderHeader?: (props: ColumnHeaderRenderProps) => ReactNode;
    renderSelect?: (props: ColumnSelectRenderProps) => ReactNode;
}

/** Card for one spreadsheet column: its status, field selector and data preview. */
export function ColumnCard({
    column,
    index,
    fields,
    takenKeys,
    messages,
    icons,
    onAssign,
    onIgnore,
    onClear,
    renderHeader,
    renderSelect,
}: ColumnCardProps) {
    const UnassignedIcon = icons?.unassigned ?? IconAlert;
    const IgnoredIcon = icons?.ignored ?? IconBan;
    const AssignedIcon = icons?.assigned ?? IconCheck;

    const key = column.assignedKey;
    const assignedField = key ? fields.find((f) => f.key === key) ?? null : null;
    const availableFields = fields.filter((f) => !takenKeys.has(f.key) || f.key === key);
    const name = column.name || '—';

    const state = key === null ? 'unassigned' : key === 'ignore' ? 'ignored' : 'assigned';
    const stateLabel = key === null
        ? messages.columns.unassigned
        : key === 'ignore'
            ? messages.columns.ignored
            : assignedField?.label ?? key;

    const clear = () => onClear?.();
    const ignore = () => onIgnore?.();
    const assign = (k: string) => onAssign?.(k);

    function onSelectChange(e: ChangeEvent<HTMLSelectElement>) {
        const val = e.target.value;
        if (!val) return;
        if (val === 'ignore') ignore();
        else assign(val);
        e.target.value = '';
    }

    const StatusIcon = state === 'unassigned' ? UnassignedIcon : state === 'ignored' ? IgnoredIcon : AssignedIcon;

    return (
        <div className={`rsm-card rsm-card--${state}`} role="listitem" aria-label={`${name} — ${stateLabel}`}>
            <div className="rsm-card__header">
                {renderHeader ? renderHeader({ column, field: assignedField, clear }) : (
                    <>
                        <span className={`rsm-card__status rsm-card__status--${state}`}>
                            <StatusIcon width={16} height={16} className="rsm-card__status-icon" aria-hidden="true" />
                            {stateLabel}
                        </span>
                        {state !== 'unassigned' && (
                            <button className="rsm-card__change-link" type="button" onClick={clear}>
                                {messages.columns.changeColumn}
                            </button>
                        )}
                    </>
                )}
            </div>

            <div className="rsm-card__column-name">{name}</div>

            {key === null && (
                <div className="rsm-card__select-area">
                    {renderSelect ? renderSelect({ column, fields, onAssign: assign, onIgnore: ignore }) : (
                        <>
                            <label htmlFor={`rsm-select-${index}`} className="rsm-card__select-label">
                                {messages.columns.columnLabel} <em>"{name}"</em>
                            </label>
                            <select id={`rsm-select-${index}`} className="rsm-card__select" defaultValue="" onChange={onSelectChange}>
                                <option value="">{messages.columns.selectPlaceholder}</option>
                                {availableFields.map((f) => (
                                    <option key={f.key} value={f.key}>
                                        {f.label}{f.requireColumn ? ' *' : ''}
                                    </option>
                                ))}
                                <option value="ignore">{messages.columns.ignoreOption}</option>
                            </select>
                            <button className="rsm-card__ignore-link" type="button" onClick={ignore}>
                                {messages.columns.ignoreColumn}
                            </button>
                        </>
                    )}
                </div>
            )}

            <div className="rsm-card__preview">
                <table className="rsm-card__table" aria-label={`${messages.columns.columnLabel} "${name}"`}>
                    <tbody>
                        {column.previewData.map((row, i) => (
                            <tr key={i}>
                                <td className="rsm-card__cell">{row || '—'}</td>
                            </tr>
                        ))}
                        {column.previewData.length === 0 && (
                            <tr>
                                <td className="rsm-card__cell rsm-card__cell--empty">—</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
