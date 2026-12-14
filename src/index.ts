import './style.css';

export { SheetMapper } from './components/SheetMapper';
export type {
    SheetMapperProps,
    ErrorRenderProps,
    IssuesRenderProps,
    ConfirmRenderProps,
} from './components/SheetMapper';
export type { DropzoneRenderProps } from './components/SheetDropzone';
export type { ColumnHeaderRenderProps, ColumnSelectRenderProps } from './components/ColumnCard';
export { useSheetMapper } from './hooks/useSheetMapper';
export type { UseSheetMapperOptions, UseSheetMapperReturn } from './hooks/useSheetMapper';
export { parseFile } from './utils/parseFile';
export { autoMatch } from './utils/autoMatch';
export { toRows } from './utils/toRows';
export { getMessages } from './i18n';

// Icon components — re-exported so users can reference defaults when partially overriding
export { IconUpload, IconFile, IconCheck, IconBan, IconAlert, IconSpinner } from './icons';

export type {
    SchemaField,
    ParsedColumn,
    ColumnState,
    MappedResult,
    MappingOutput,
    SheetMapperError,
    SheetMapperErrorCode,
    Messages,
    MessagesOverride,
    Locale,
    Icons,
    IconComponent,
    MatcherFn,
    TransformFn,
    RowIssue,
    RowValidator,
} from './types';
