# react-sheet-mapper

Your users upload a spreadsheet and say which column is which.
You get the data in the shape your app expects.

Give it your field list and it handles the upload, the column preview,
the auto-matching, the validation and the output.

React port of [`@dazzadev/vue-sheet-mapper`](https://github.com/dazza-dev/vue-sheet-mapper).

## Features

- **Excel & CSV** — reads `.xlsx`, `.xls` and `.csv`, detecting the text encoding
- **Auto-match** — maps columns to fields by key, label or aliases, accent-insensitive
- **Late schemas** — `fields` may arrive from your API after the file is picked; columns are re-matched when their content changes
- **Two output modes** — the mapped rows, or the raw file plus a mapping dictionary for server-side imports
- **Bring your own validation** — one hook hands you every row; zod, yup, your own function or your backend
- **i18n** — 5 built-in locales (en, es, fr, pt, nl) with per-key overrides
- **Themeable** — every visual property is a CSS custom property; icons and strings are replaceable
- **Headless** — `useSheetMapper` carries the whole flow with no markup
- **TypeScript** — full type declarations included

## Installation

```bash
npm install @dazzadev/react-sheet-mapper
npm install https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```

```bash
pnpm add @dazzadev/react-sheet-mapper
pnpm add https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
```

`react`, `react-dom` (18 or later) and `xlsx` are peer dependencies.

### Security

The file a user uploads goes straight into SheetJS, so which build of SheetJS
you install is a security decision.

**The `xlsx` package on npm is stale.** SheetJS stopped publishing there after
`0.18.5` (2022). Two high-severity advisories affect that release (prototype
pollution and ReDoS), and both are fixed in later builds that were never
published to npm. `npm install xlsx` therefore gets you the vulnerable code.
Install the patched build from the SheetJS CDN as shown above: it installs under
the same `xlsx` name with the same API, and the peer range `>=0.18.0` accepts it.

`npm audit` and Dependabot will keep flagging `xlsx` even after you switch: the
advisories are recorded against the npm package with no fixed version.

## Quick start

```tsx
import { SheetMapper } from "@dazzadev/react-sheet-mapper";
import "@dazzadev/react-sheet-mapper/style.css";
import type { MappedResult, SchemaField } from "@dazzadev/react-sheet-mapper";

const fields: SchemaField[] = [
  { key: "name", label: "Name", requireColumn: true },
  { key: "email", label: "Email", requireColumn: true },
];

export function ContactsImport() {
  return (
    <SheetMapper
      fields={fields}
      onMapped={(results) => {
        // one entry per assigned column
        console.log(results as MappedResult[]);
      }}
    />
  );
}
```

## Output modes

`output` decides what `onMapped` receives.

- **`output="rows"`** (default) — `MappedResult[]`, or the result of your
  `transform` if you pass one. The file is read in the browser.
- **`output="mapping"`** — a `MappingOutput`: the original `File`, the mapping
  dictionary (`{ 0: 'name', 2: 'email' }`, spreadsheet column index to field key)
  and whether row 1 is a header. Use it when your backend reads the file itself.
  `transform` is ignored in this mode.

```tsx
<SheetMapper
  fields={fields}
  output="mapping"
  onMapped={(payload) => sendToMyBackend(payload as MappingOutput)}
/>
```

Validation runs before `onMapped` in both modes: unassigned columns and missing
required fields call `onError` instead.

The `mapping` keys are **spreadsheet column indexes**, not positions in the
`columns` array. A column whose data cells are all empty is hidden from the UI
but does not shift the indexes your backend receives.

## Row validation

```tsx
<SheetMapper
  fields={fields}
  validateRows={(rows) =>
    rows.flatMap((row, index) =>
      row.email.includes("@") ? [] : [{ index, field: "email", message: "Not a valid email" }],
    )
  }
  onInvalid={(issues) => console.log(issues)}
/>
```

The validator receives every row at once and may be async. When it returns
problems, they are listed in the component and `onInvalid` is called instead of
`onMapped`.

## Props

| Prop                | Type                                   | Default  | Description |
| ------------------- | -------------------------------------- | -------- | ----------- |
| `fields`            | `SchemaField[]`                        | —        | **Required.** The target schema your file columns map to. |
| `locale`            | `'en' \| 'es' \| 'fr' \| 'pt' \| 'nl'` | `'en'`   | UI language. |
| `messages`          | `MessagesOverride`                     | —        | Override individual strings for the active locale. |
| `icons`             | `Icons`                                | —        | Replace any default icon with your own component. |
| `matcher`           | `MatcherFn`                            | —        | Custom auto-match function. Replaces the built-in key/label/alias matcher. |
| `output`            | `'rows' \| 'mapping'`                  | `'rows'` | What `onMapped` receives. |
| `transform`         | `TransformFn`                          | —        | Convert each data row before `onMapped`. Return `null` to exclude a row. Ignored when `output` is `'mapping'`. |
| `previewRows`       | `number`                               | `5`      | How many data rows to show in each column card. |
| `defaultHasHeaders` | `boolean`                              | `true`   | Whether the first row is treated as a header on load and after reset. |
| `autoIgnore`        | `boolean`                              | `false`  | Set unmatched columns to "ignore" after auto-matching. |
| `autoConfirm`       | `boolean`                              | `false`  | Validate right after auto-matching and call `onMapped` if everything is valid. |
| `maxFileSize`       | `number`                               | —        | Maximum file size in bytes, checked before parsing. |
| `maxRows`           | `number`                               | —        | Maximum number of data rows, checked after parsing. |
| `validateRows`      | `RowValidator`                         | —        | Checks the mapped rows; blocks `onMapped` when it returns anything. |
| `maxIssuesShown`    | `number`                               | `50`     | How many problems to list at once. |
| `accept`            | `string`                               | `'.csv,.xls,.xlsx'` | File types the file picker offers. |
| `encoding`          | `string`                               | —        | `TextDecoder` label (e.g. `'shift-jis'`) forcing the encoding of CSV/text files. Ignored for `.xlsx` and `.xls`. |
| `className`         | `string`                               | —        | Extra class names for the root element. |

## Callbacks

| Callback          | Payload                                           | When |
| ----------------- | ------------------------------------------------- | ---- |
| `onMapped`        | `MappedResult[] \| MappingOutput \| unknown[]`    | After successful validation. |
| `onError`         | `SheetMapperError`                                | A file or validation error occurs. |
| `onFilePicked`    | `File`                                            | The user selects a file, before parsing. |
| `onColumnsLoaded` | `{ name: string; assignedKey: string \| null }[]` | The file is parsed; includes the initial auto-match result. |
| `onInvalid`       | `RowIssue[]`                                      | `validateRows` reported problems (instead of `onMapped`). |
| `onReset`         | —                                                 | The user clicks "change file" and returns to the dropzone. |

## Render props

| Prop                 | Receives                              | Replaces |
| -------------------- | ------------------------------------- | -------- |
| `renderDropzone`     | `{ open, isDragging, file }`          | The whole dropzone area. |
| `renderError`        | `{ error, dismiss }`                  | The error banner. |
| `renderIssues`       | `{ issues, row, recheck }`            | The list of row problems. `row(issue)` gives the spreadsheet row number. |
| `renderConfirm`      | `{ validate, loading }`               | The confirm button. |
| `renderColumnHeader` | `{ column, field, clear }`            | The header of each column card. |
| `renderColumnSelect` | `{ column, fields, onAssign, onIgnore }` | The field selector of each unassigned column card. `fields` is unfiltered. |

```tsx
<SheetMapper
  fields={fields}
  renderConfirm={({ validate, loading }) => (
    <button disabled={loading} onClick={validate}>Import now →</button>
  )}
/>
```

## Theming

Import `@dazzadev/react-sheet-mapper/style.css` and override any of these
custom properties on `.rsm` or an ancestor:

```css
.rsm {
  --rsm-primary: #2563eb;
  --rsm-primary-hover: #1d4ed8;
  --rsm-success-color: #15803d;
  --rsm-warning-color: #b45309;
  --rsm-danger-color: #dc2626;
  --rsm-text-color: #111827;
  --rsm-muted-color: #6b7280;
  --rsm-border-color: #e5e7eb;
  --rsm-card-bg: #fff;
  --rsm-dropzone-bg: #f9fafb;
  --rsm-dropzone-hover-bg: #eff6ff;
  --rsm-input-bg: #fff;
  --rsm-link-color: #2563eb;
  --rsm-radius: 8px;
  --rsm-radius-sm: 4px;
}
```

## Headless usage

```tsx
import { useSheetMapper } from "@dazzadev/react-sheet-mapper";
import type { SchemaField } from "@dazzadev/react-sheet-mapper";

function MyImporter({ fields }: { fields: SchemaField[] }) {
  const mapper = useSheetMapper(fields, { autoIgnore: true });

  return (
    <>
      <input type="file" onChange={(e) => e.target.files?.[0] && mapper.loadFile(e.target.files[0])} />
      {mapper.columns.map((col, i) => (
        <select key={i} value={col.assignedKey ?? ""} onChange={(e) => mapper.assignField(i, e.target.value || null)}>
          <option value="">—</option>
          {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          <option value="ignore">Ignore</option>
        </select>
      ))}
      <button disabled={!mapper.isValid} onClick={() => console.log(mapper.validate())}>Import</button>
    </>
  );
}
```

`useSheetMapper(fields, options)` returns the state (`columns`, `hasHeaders`,
`loading`, `error`, `file`, `hasFile`, `takenKeys`, `unassignedColumns`,
`missingRequiredFields`, `isValid`, `mapping`, `issues`, `checkingRows`) and the
actions (`loadFile`, `assignField`, `ignoreColumn`, `ignoreUnassignedColumns`,
`clearColumn`, `toggleHeaders`, `validate`, `checkRows`, `issueRow`, `reset`,
`setError`, `dismissError`). The actions are stable across renders and always act
on the latest state, so `validate()` right after `assignField()` sees the new
assignment. Options are read fresh on every call. `assignField`, `ignoreColumn`
and `clearColumn` take the position in the `columns` array, not
`ColumnState.index`.

## Exports

`SheetMapper`, `useSheetMapper`, `parseFile`, `autoMatch`, `toRows`,
`getMessages`, the default icons (`IconUpload`, `IconFile`, `IconCheck`,
`IconBan`, `IconAlert`, `IconSpinner`) and every type.

## Contributing

```bash
pnpm install
pnpm test         # the suite
pnpm typecheck    # TypeScript
pnpm build        # typecheck + library build
```

## License

MIT
