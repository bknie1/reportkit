# ReportKit

Drop in a spreadsheet and get a chart or a Gantt chart in your template colors, or write a report as plain markdown with a few extra marks and get a finished, styled report: a header band, progress bars, stat cards, status pills, callouts, tables and UML diagrams. It runs offline as a desktop app, a single HTML file, or a command line tool, and the whole look (palette, font, logo, images) comes from a template file you can swap, import and export.

![ReportKit Studio in Chart mode: a Gantt chart drawn from a spreadsheet](docs/images/studio-chart.png)

## Quick start

Open `dist/studio.html` after `npm run build`, or run the desktop app:

```bash
npm install
npm start
```

Press **Demo** in the Studio to load a guided tour: each mark is shown as the text you write beside the result you get.

The Studio edits the markdown on the left and shows the finished report on the right. Print it to PDF or download it as HTML.

![ReportKit Studio in Report mode: markdown on the left, the styled report on the right](docs/images/studio-report.png)

### Build a report by right-clicking

You do not need to know the markup. Right-click in the editor and pick a component: sections, headline numbers, stat cards, tables, callouts, charts, diagrams or a test card. It is inserted at the cursor with its placeholder text selected, so you type over it, and Ctrl+Z takes it back out. Right-click a block in the finished report to add a component below it. The Insert toolbar has the common ones as buttons that you can click or drag into the text, and **All components** opens the full menu. Hold Shift while right-clicking to get the browser's own menu.

![The right-click menu open over the editor, with the Charts group showing](docs/images/studio-menu.png)

### Edit the report itself

The preview is not read-only. Hover a block in the report and a toolbar appears with **Drag**, **Up**, **Down**, **Edit**, **Copy** and **Delete**. Drag a block, or drag a button from the Insert toolbar, and a gold line shows where it will land.

![Hovering a chart in the report: an outline and a toolbar with Drag, Up, Down, Edit, Copy and Delete](docs/images/studio-click-edit.png)

**Click text to edit it where it is.** Headings, paragraphs, quotes, list items, table cells, stat card numbers and labels, callout titles and text, definitions, progress bar labels and the headline beside a ring all turn into an editable field in place. The field shows the text's markdown, so **bold** and [[Status]] marks stay editable. Press Enter to save (Ctrl+Enter in a paragraph), Escape to cancel, or click away to save.

![Editing a paragraph in place: the text is outlined and shows its markdown](docs/images/studio-inline.png)

For everything else, and whenever you want the whole block at once, press **Edit** on the toolbar or click a chart, ring or other part that is not plain text. That opens a form: the rows of stat cards, progress bars, checklists and definitions, the cells of a table, the colors and type of a callout. A chart opens with its type, columns and data grid beside a live preview. **Edit as text** shows the block's markdown for anything the form does not cover, and clicking the header band edits the title, cover and footer.

**On a touchscreen**, tap a block once to select it and show the toolbar, tap it again to edit, and hold the **Drag** button to move it. Buttons from the Insert toolbar can be dragged into the report with a finger too.

![The chart editor: options on the left, a live preview and the data grid on the right](docs/images/studio-edit-dialog.png)

Every change is written back into the markdown, so the text on the left stays the one source of truth. Ctrl+Z in the editor or the **Undo** button on the message that appears takes a change back out.

The **Document** group fills in the header: a title block, a full-page cover, a contents page, and a source and footer line. **Charts > Chart from a spreadsheet** takes you to Chart mode, and **Add to report** brings the chart back as a block. The components live in `studio/components.js`; add an entry there and it appears in the menu.

From the command line:

```bash
node src/cli.js report.md report.pdf
node src/cli.js report.md deck.pptx
node src/cli.js report.md report.html --template my-brand.rktemplate.json
node src/cli.js --export-template my-brand.rktemplate.json
```

PDF output needs Chrome, Edge or Chromium installed (set `REPORTKIT_BROWSER` to its path if it is not found). The desktop app prints PDFs itself.

### Publish to the web

**Publish** puts the report on GitHub Pages as a public web page, using your own GitHub account. Nothing goes through a ReportKit server, and there is no ReportKit account.

![The Publish dialog: token, repository, page file and a public-web confirmation](docs/images/studio-publish.png)

1. Create a classic token with only the `public_repo` permission at github.com/settings/tokens and paste it in. The desktop app can remember it, encrypted with the operating system's key store; the browser version never stores it.
2. Pick a repository name (it is created if it does not exist) and a page file name. One repository can hold many pages, one per file name.
3. Tick that you understand the page will be public, and press **Publish**. The link appears when it is done; GitHub can take a minute to start serving a new page.

Publishing again to the same file asks you to tick **Replace**. **Take this page down** deletes the file from the repository. Before you publish, the report is checked for email addresses, nine-digit numbers (student or employee IDs) and Social Security-shaped numbers, and warned about if any are found. GitHub Pages on a free account is public only, so do not publish anything private.

## Charts from a spreadsheet

Press **Chart** in the Studio, drop in an `.xlsx`, `.csv` or `.tsv` file, and pick the columns. The file is read on your computer; nothing is uploaded. The chart is drawn in the active template's colors, so a template change restyles it.

| Chart | Columns you pick |
|---|---|
| Gantt chart | Task, start date, end date (or duration in days), and optionally a group (sets the color) and a progress column. A task with no end date is a milestone |
| Column chart, stacked columns, line, area | Categories or dates, and one or more number columns |
| Ranked bars | Names and one or more number columns, largest first |
| Share of total | Names and one number column; more than six parts fold into Other |

![A Gantt chart: tasks on a timeline, colored by phase, with progress, milestones and a line for today](docs/images/chart-gantt.png)

Every chart type, drawn from the same sample workbooks in `examples/` (`project-plan.xlsx` and `enrollment.xlsx`), in the default template:

<table>
<tr>
<td width="50%"><img src="docs/images/chart-column.png" alt="Column chart"><br><sub>Column chart</sub></td>
<td width="50%"><img src="docs/images/chart-stacked.png" alt="Stacked columns"><br><sub>Stacked columns</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/chart-line.png" alt="Line chart"><br><sub>Line chart</sub></td>
<td width="50%"><img src="docs/images/chart-ranked.png" alt="Ranked bars"><br><sub>Ranked bars</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/images/chart-share.png" alt="Share of total"><br><sub>Share of total</sub></td>
</tr>
</table>

The Studio guesses the columns from their names and contents (dates, numbers, words like Start, End, Phase, Progress), so most sheets draw correctly on the first try. If the header is not on the first row, set **Header row**. Export with **Save SVG**, **Save PNG**, **Copy image** (paste into a slide or document) or **Save as PDF**, or press **Add to report** to place the chart in a report as a `:::chart` block that carries its own data.

### A chart inside a report

`Add to report` writes a `:::chart` block: option lines that name the columns, then the data as CSV. The report is still one text file. This is `examples/chart-report.md`:

````markdown
:::chart gantt Release plan
task: Task
start: Start
end: End
group: Phase
progress: Percent done

Task,Phase,Start,End,Percent done
Gather requirements,Discovery,2026-11-02,2026-11-20,100
Design data model,Design,2026-11-23,2026-12-18,80
Build import,Build,2027-01-11,2027-02-26,20
Go live,Launch,2027-05-10,,
:::
````

![A report with a Gantt chart and a column chart](docs/images/report-with-charts.png)

For a column, line, area, stacked or ranked chart, name the category column with `x:` and the value columns with `y:`, for example `y: Applied, Enrolled`. A Gantt option line can also use `duration:` instead of `end:`.

### From the command line

```bash
node src/cli.js chart plan.xlsx plan.svg --task Task --start Start --end End --group Phase --title "Project plan"
node src/cli.js chart counts.xlsx counts.pdf --type bar --x Term --y "Applied,Enrolled"
```

Dates read as 2026-03-14, 3/14/2026, 14 Mar 2026 or Mar 14, 2026, or as dates in Excel. Older `.xls` and password-protected workbooks are not supported; save as `.xlsx` or CSV.

## Markdown+

Everything in plain markdown works. A number becomes a metric only when you mark it; nothing is inferred from prose.

| Write | Get |
|---|---|
| `---` block with `title`, `kicker`, `subtitle`, `source`, `footer` | Header band and footer line |
| `cover: full` in the `---` block, with `tagline`, `byline`, `author`, `version`, `date` | Full-page cover in place of the header band (see `examples/cover.md`) |
| `contents: yes` in the `---` block | Contents page after the cover, built from the section headings |
| `- [80%] Label {blue}` or `- [45/60] Label` | Progress bar; a list of these stacks as meters |
| `[70%]` or `[45/60]` in a table cell | Mini bar in the cell |
| `:::stats` with lines `- 55 \| Label \| Sub \| color` | Big-number cards |
| `:::bar Title` with lines `- 55 Label {color}` | One stacked bar sized by the numbers, with legend |
| `:::hero 76% \| Label`, headline line, paragraph line | Donut ring with headline |
| `[[Done]]`, `[[Blocked\|red]]` | Status pill; common words pick a color |
| `> [!good] Title` then `>` body lines | Callout: note, good, warn, bad |
| `- [x]` / `- [ ]` | Checklist |
| `:::defs` with lines `- Term :: meaning` | Definition grid |
| `:::panel Title`, `:::columns` split by a `\|\|\|` line | Boxed group, two columns |
| `:::testcard 1 Title` with `Key :: value` meta lines, markdown, then `Pass: ...` and `Fail: ...` | Numbered test card: a title and description, a meta row, `Link:` and `Record:` lines, a `**Label** · note` heading, and closing green Pass and red Fail boxes |
| `::::example` | Shows the text you wrote beside the result; add `stack` to put the result below |
| `:::chart gantt Title` with option lines (`task: Task`, `start: Start`, `end: End`, `group: Phase`) then the data as CSV | A chart drawn from the data in the block; types are gantt, bar, hbar, stacked, line, area, share |
| `` ```mermaid `` | UML, flow or Gantt diagram, drawn offline |
| `::: mermaid` ... `:::` | The same diagram written the Azure DevOps wiki way, so wiki pages render as-is |
| `[[_TOC_]]` | Contents list of the section headings (the Azure DevOps wiki tag) |
| `![Caption](asset:name)` | An image stored in the active template |
| `![Caption](images/shot.png)` | An image file; relative paths resolve from the folder of the `.md` file, in HTML and PDF output alike |
| `<!-- pagebreak -->` | New printed page |

A block closes on a line with exactly as many colons as opened it, so nest by giving the outer block more colons.

Mark colors are `blue gold green sage amber red grey`. In a template, blue is the primary color and gold is the accent.

## PowerPoint

Press **PowerPoint** in the Studio, tick the parts you want, and download a `.pptx`. It is written by ReportKit itself (no library and no PowerPoint needed), in the active template's colors, font and logo, as a 16:9 deck of editable text boxes and tables.

Every titled `:::panel` and every `##` section can become slides. Inside one, repeated parts turn into cards, up to six to a slide: lines that start with a bold title, nested panels, `###` subsections or stat cards. Other text and tables flow down the slide and continue on the next one. Charts, diagrams and images are left out, and you are told when they are.

With nothing chosen, panels placed before the first section (a summary page) are exported; otherwise the sections are.

```bash
node src/cli.js report.md --list-slides
node src/cli.js report.md deck.pptx
node src/cli.js report.md deck.pptx --slides sections --no-title-slide
node src/cli.js report.md deck.pptx --slides "1,3-5" --template my-brand.rktemplate.json
```

## Templates

A template is one JSON file, `*.rktemplate.json`. It holds a name, a twelve-color palette, a font stack, a logo and named image assets.

```json
{
  "format": "reportkit-template",
  "version": 1,
  "name": "Example",
  "colors": {
    "primary": "#1e3a5f", "primary2": "#2f5d8a", "accent": "#e0a526", "accentDeep": "#8a6410",
    "ink": "#1c2530", "muted": "#5b6774", "success": "#2e9e4f", "sage": "#7cc9a0",
    "warning": "#e08a1a", "danger": "#d93a46", "info": "#1f64c4", "grey": "#c4c9cf"
  },
  "font": "\"Segoe UI\",Arial,sans-serif",
  "logo": { "svg": "<svg ...>", "height": 26, "color": "#ffffff" },
  "assets": { "diagram": "data:image/png;base64,..." }
}
```

- **Logo:** `svg` markup (it takes the `color` value) or `src` as a `data:image/...` URI. Use `"logo": null` for none.
- **Assets:** `data:image/...` URIs only, referenced in a report as `![Caption](asset:diagram)`.
- **Tints and shades** (borders, pill backgrounds, text on colored fills) are derived from the palette, so twelve colors restyle the whole report.
- **Studio:** use **Edit template** to change colors, the logo and images with a live preview, **Export** to save the file, and **Import** to load one. Templates you save are kept in the app.
- **CLI:** `--template file.rktemplate.json`. `--export-template` writes the built-in default as a starting point; the same file is in `templates/default.rktemplate.json`.

Templates from other people are treated as untrusted data: colors must be hex values, SVG logos are stripped of scripts and event handlers, and assets must be data images.

## Build the desktop app

```bash
npm run dist            # portable exe and installer in release/
npm run dist:portable   # portable exe only
```

The build uses electron-builder. Code signing is off, so Windows SmartScreen may warn on first run.

## Project layout

| Path | What it is |
|---|---|
| `src/render.js` | The renderer and template rules. Pure, runs in node and the browser |
| `src/sheet.js`, `src/charts.js` | Spreadsheet reader (.xlsx and CSV, no dependencies) and the SVG chart drawer |
| `src/pptx.js` | The PowerPoint writer: report to slides, and the zip of XML parts |
| `src/publish.js` | Publishing to GitHub Pages through the REST API, with the fetch call injectable so it is tested against a fake GitHub |
| `src/cli.js`, `src/pdf.js` | Command line and PDF through an installed browser |
| `studio/` | Studio source (the component menu is `components.js` and `menu-ui.js`; editing in the preview is `blocks.js` and `preview-edit.js`); `npm run build` inlines everything into `dist/studio.html` |
| `electron/` | Desktop shell and native PDF export |
| `templates/` | The default template as a file |
| `docs/images/` | The screenshots in this file |
| `examples/` | `demo.md`, `sample.md`, `chart-report.md`, and sample spreadsheets (`project-plan.xlsx`, `enrollment.xlsx`) |
| `vendor/` | Bundled Mermaid, see `NOTICE.md` |

Run the tests with `npm test`.

## License

MIT. See `LICENSE` and `NOTICE.md`.
