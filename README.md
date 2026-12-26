# Nothing Due

Your deadlines, grades and tasks in one place, for Chrome, Zen and Firefox.

It reads your courses and grades from Canvas and shows them in a workspace of widgets you arrange yourself, including offline.
The widgets are Today, What changed, To-do, Assignments, Courses, Calendar, Notes, Grades, Focus timer and Quick links.

**It works with the Canvas of UT Dallas** (utdallas.instructure.com). For another school it has to be [built from source](DEVELOPING.md).

## Install

### Zen or Firefox

1. On the [latest release](https://github.com/77YR/NothingDue/releases/latest), click the file that ends in `.xpi`.
2. Allow the installation when the browser asks, then choose "Add".

It updates itself. If the file is saved instead of installed, drag it from your downloads into the browser window.

### Chrome

1. On the [latest release](https://github.com/77YR/NothingDue/releases/latest), download `nothing-due-chrome-….zip` and unzip it into a
   folder you will keep.
2. Open `chrome://extensions` and turn on "Developer mode" at the top right.
3. Choose "Load unpacked" and select the unzipped folder.

To update, replace the files in that folder with those of the new release and press the reload arrow on the extension's card.
Do not remove the extension first, as that deletes its data.

### Start

Click the extension's button in the toolbar (in Chrome, pin it from the puzzle icon), then "Sync with Canvas" at the top, and sign in.
Your New Tab page stays as it is.

## Your data

Everything stays in your browser. There is no account and no server. The extension opens your Canvas Courses page and
the Grades page of each current course in background tabs, reads them and closes them again. It changes nothing in Canvas and never sees your
password. It saves your scores, but not course totals or instructor comments. In Zen and Firefox, the browser asks GitHub for new versions.

## Use it

- **Sync:** when you are signed in to Canvas and your data is more than an hour old, it is read again by itself. The button at the
  top of every page says how old your data is. Press it to open Canvas, sign in if asked, and read everything again.
- **Bar:** the same on every page. It leads to Workspace, Work, Grades and Settings, and the name leads back to the workspace.
- **Move:** drag a widget by its title bar.
- **Resize:** drag its right edge, bottom edge or bottom right corner, or use the width and height buttons in its ⋮ menu.
- **Keyboard:** focus the dots beside the title. Arrow keys move the widget, Shift and arrow keys resize it.
- **Add or reset:** "Add widgets". To remove a widget, use its ⋮ menu. "Settings" in the bar
  at the top opens a page with five sections: Personal (earlier semesters, backup, "Clear Canvas data"), Appearance, Courses, Widgets and Grades.
- **Courses:** in Settings, give a course a nickname, a color and details, or hide it. Hidden courses still count in the GPA.
- **Today:** what is overdue, due today, tomorrow and soon. "Plan today" puts something on today's list without touching its due date.
- **What changed:** new assignments, moved due dates and new grades, found by comparing each Grades page with the last time it was read.
- **To-do:** "Edit" adds your own target date, estimate, notes and steps. They never change the Canvas due date.
- **Work page:** "Work" in the bar. A focus timer with breaks, your tasks, notes and quick links, and a history of your focus time.
- **Quick links:** the common Canvas pages are always there. Add your own below them.
- **Backup:** saves what you made to a file, and loads it in another browser. The file is not encrypted and has no Canvas data.
- **Grades page:** "Grades" in the bar. It starts on your overall GPA, and the list beside it has a page for each course. Each page has a
  graph, a calculator, what-if scores and "What do I need?". A course page ends with that course's weights and cutoffs, the same
  ones as in Settings. What-if scores last while the page is open and are never saved.
- **Grades widget:** switch between List, Graph and GPA at its top. "Weights" in its ⋮ menu opens Settings, Grades, where you set each course's
  weights, dropped scores, letter cutoffs and credit hours, and copy them to other courses. Weights that Canvas shows are filled in.
  Course grades and the GPA are estimates from graded work. The GPA graph goes by due dates, because Canvas does not say when
  work was graded.

Wide windows have 12 columns, windows under about 1000 pixels have 6, and very narrow ones have 1. Each remembers its own arrangement.

## Known limits

- Your data is updated while you use Canvas or press Sync, not while you are signed out.
- The newer Canvas Grades page is not supported. Such a course is counted as missed on the Sync button.
- Exact due dates come from undocumented data inside the page. Canvas can change it at any time.
- Scores were checked against one real course. Course totals are not read, because that course hides them.
- Canvas mobile, observer and teacher views are not supported.

## Where it came from

Nothing Due is the successor to [LMS Task Manager](https://github.com/77YR/lms-task-manager), an Android app I built to track coursework.
That app needed Canvas API access I could not get, so this one reads the Canvas pages you are already signed in to.
