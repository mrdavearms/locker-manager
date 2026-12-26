# Locker Manager: user guide

This guide is for school office staff and year level leaders. Each section is one task.
The same guide is inside the app: click **Guide** at the top.

_Last updated: 26 December 2026._

## Getting started

The first time you open a school file on a computer, a short tour shows you around. It
takes about a minute. Click **Skip the tour** if you would rather start straight away. It
does not appear again on that computer.

To take the tour again at any time, click **Guide** at the top, then **Take the tour**. Or
open the **Help** menu and choose **Take the tour again**.

While a school is new, Home shows a **Getting started** list to whoever is editing the file:

1. Set up your school.
2. Import your students.
3. Give out lockers.
4. Print locker labels.
5. Print the letters.

Each step ticks itself off when it is done, and the list goes away when all five are done.
To put it away sooner, click **Hide this list**. To bring it back, click **Guide**, then
**Show the getting-started list**.

A school that does not print labels or letters can click **We don't use this** on that step, and it counts as done. Click **Use it after all** to change your mind.

The **Guide** button opens this guide at the help for the screen you are on. Search it for
any task, and click **Show me** to go to the right screen.

If a button is grey, look nearby for a line of text that says why.

## Install Locker Manager on Windows

1. Open https://github.com/mrdavearms/locker-manager/releases in your browser.
2. Under the newest version, click the file whose name starts with **Locker-Manager-Setup**.
3. When the download finishes, open it. If the browser asks whether to keep the file, choose **Keep**.
4. If a blue screen says "Windows protected your PC", click the small **More info** link, then **Run anyway**. This appears only because the app is not yet registered with Microsoft. It is safe.
5. Follow the installer. Leave **Only for me** chosen: you then do not need an administrator. (**Anyone who uses this computer** needs one.)
6. Locker Manager opens when the installer finishes, and appears in the Start menu.

## Install Locker Manager on a Mac

1. Open https://github.com/mrdavearms/locker-manager/releases in your browser.
2. Under the newest version, click the file whose name ends in **universal.dmg**.
3. Open the downloaded file and drag **Locker Manager** onto the **Applications** folder shown beside it.
4. Open **Applications** and double-click **Locker Manager**. The Mac will say it cannot check the app. Click **Done**.
5. Open **System Settings**, then **Privacy & Security**. Scroll to the bottom. Next to the message about Locker Manager, click **Open Anyway**, then **Open Anyway** again, and enter your Mac password if asked.
6. From now on it opens like any other app.

## Updates

You do not need to do anything. A few seconds after Locker Manager opens, and every four
hours, it checks for a newer version. It updates itself on Windows and on a Mac.

If it finds a new version when it opens, before you have opened your school's file, it
downloads it straight away and restarts into the new version by itself. A bar at the top
shows the download. Click **Skip for now** if you need to start work at once; the update then
installs when you next close the app.

If it finds a new version while you are working, it downloads in the background. A green
bar appears saying it is ready. Click **Restart and update**, or just close the app when you
finish and it updates then. It never restarts in the middle of a save, a print or an
import, and your changes are saved first.

On a Mac the app can only replace itself when it lives in your **Applications** folder and
your Mac account is allowed to change that folder. If not, the bar at the top says why and offers
**Open the download page**. Download the new version and install it exactly as above. Your
settings and data are kept. The most common fix is to drag Locker Manager into
Applications once and open it from there.

To check by hand, open the **Help** menu (on a Mac, the **Locker Manager** menu) and choose
**Check for updates…**. To go straight to the page where every version can be downloaded,
open the **Help** menu and choose **Open the download page**.

If you would rather install updates yourself, go to **Settings**, **This computer**, and set
**Install updates by themselves** to **No, tell me and I will download it**. The app still
checks. When a new version is out, a bar at the top says so and offers **Open the download
page**. If this setting shows **Set by your IT team**, it cannot be changed here.

Updates come from GitHub. If Locker Manager's update checks have failed for 30 days in
a row, a yellow bar at the top says so, because your copy may be out of date. The usual cause is a
school network that blocks GitHub. Ask your IT team to allow `github.com` and
`release-assets.githubusercontent.com`, or click **Open the download page** and install the
latest version over the top. Your settings and data are kept.

## Find out which version you have

The version shows in three places:

- at the top right of the Home screen,
- in the bar along the bottom of the window (in a wide window),
- under the welcome screen, before a file is open.

It reads like **Version 0.11.0 · 3f2c1ab · built 9 Oct 2026**. The short code after the
version (here 3f2c1ab) names the exact build. If you report a problem, quote the whole line.
**About** at the top right (also in the **Help** menu, and on a Mac in the **Locker Manager**
menu) gives the same details, with the time of the build.

## Register Locker Manager

From version 0.13.0, each school registers Locker Manager once. It is free. Registration
lets Dave Armstrong, who makes Locker Manager, know which schools use it.

**Register before you update, if you can.** Most schools are approved the same day, and
nearly always within a day. An updated copy that has no key can look at your school's
file but cannot change it until the key arrives.

### Register your school

1. Open Locker Manager and click **Register this school**. You can also click **Help**,
   then **Registration…**.
2. Type your name, your school, your email address and your school's state. Your role and any
   notes are optional.
3. Tick the box to agree to the privacy note, then click **Send**.
4. Wait for the email with your key. It comes from dave@dandsarmstrong.com.
5. Click **I have a key**, paste the key, and click **Use this key**. The app checks it
   straight away and says **Registered to** your school's name.

If Locker Manager cannot send the form (for example, your school's network blocks it), it
offers two other ways: open the registration page on the Locker Manager website, or write
an email to Dave with your details already filled in.

### One key covers the whole school

The key is saved inside your school's data file. Every computer that opens the file is
registered, so you paste the key only once. The computer also keeps its own copy, so it can
open other files and make a new one.

School IT can also put the key on every computer at once. See the IT guide.

### Until the key arrives

A copy with no key still lets you:

- look up students and lockers
- print lists and export without codes
- try the demo school
- update Locker Manager

It does not let you change the school's file, show, print or export codes, make a new
file, make a practice copy, rebuild a file from an export, or use **Open a backup…**. The
banner at the top says this copy is not registered, with buttons to register or enter
a key. Once the key is entered, everything works again. Nothing is lost while you wait.

### What is sent, and what is not

When you click **Send**, Locker Manager sends your name, school, email address, state,
role and any notes you add to the registration service, once. Dave sees them and nobody else does.

Nothing from your school's file is ever sent. No student names, no lockers, no codes. The
app never sends anything to check a key. It checks the key on the computer, with no
internet.

## Tell the app who you are

The first time you open Locker Manager on a computer it asks **Who is using this computer?**

1. Check the name in the box. Change it if it is not you.
2. Click **This is me**.

Your name appears next to every change you make, and tells other staff when you are
editing. To change it later, click your name at the top right.

## Open your school's file

Your school keeps everything in one file that ends in **.lockers**, usually in a shared
folder such as OneDrive or SharePoint.

1. On the Welcome screen, click **Open your school's file**.
2. Find the file in your school's shared folder and click **Open**.

Next time, it is in the list **Opened recently on this computer**. Click **Open** beside it.

Your IT team can set the school's file for every computer. The Welcome screen then shows
**Your school's file, set by your IT team**: click **Open it**. IT can also hide **Try the
demo school**.

If a yellow box says **This might not be the shared file**, you may have opened a copy from
Downloads or an email. Close it and open the one in the shared folder instead.

If a message says **This file has not finished syncing**, OneDrive is still downloading it.
Wait a minute and try again.

## Start a new school file (first-time set-up only)

Only one person does this, once, for the whole school.

1. On the Welcome screen, click **Start a new school file**.
2. Type the school's name and click **Choose where to save…**.
3. Choose your school's shared folder, so everyone opens the same file. Click **Create**.

## Practise with the demo school

1. On the Welcome screen, click **Try the demo school**.
2. Everything you see is made up. Every screen shows **DEMO**, and every label, letter and
   report printed from it carries a pale **DEMO** mark, so it is never handed out by mistake.
3. When you finish, click **Close file** at the bottom right.

The demo starts fresh every time you open it.

## When someone else is editing

Only one person can change the file at a time. If someone else has it open, an orange box
says, for example, **Being edited by Hannah on OFFICE-PC since 9:12 am**, and the bottom
bar says **Read-only**.

- You can still look things up, and print labels and lists that carry no codes.
- Codes, and letters that carry codes, are locked on a read-only computer. Every code that is shown is
  recorded in the file, and only the computer that is editing can write to the file. The
  screen says this where a code would be.
- Every screen shows who is editing.
- Your screen updates by itself when they save.
- When they close the file, a **Start editing** button appears. Click it to make changes.

If their computer has gone quiet for more than 10 minutes (for example it crashed or was
put to sleep), the box offers **Take over editing**. Only click it if you are sure they are
not working on the file. Anything they had not saved stays on their computer as a backup.

## The message strip and Undo

After most changes a strip at the bottom of the screen says what happened. It stays for 8
seconds and has an **Undo** button. Click it straight away if the change was a mistake. For
older changes, see **Undo a mistake**.

## Saving

You never need to save. Every change is saved a couple of seconds after you make it, and
again when you close the file. The bottom bar shows **Saved** and the time.

If a red box says **Your latest changes are not saved yet**, your changes are safe in the
app. The app keeps trying. Check your internet connection and that OneDrive is running. If
you close while it still cannot save, see **Close the file**.

## If two versions of the file exist

Sometimes two computers change the file at the same moment, and you see **Someone else
changed this file**, or a yellow box says **Found 1 copy of this file**.

1. Read the two sides. Each lists what was done only in that version.
2. Choose the version to keep: **Keep my version** or **Keep the other version** (for a
   copy: **Keep the current file** or **Use the copy instead**).

**Or keep both sets of changes**: under **Or keep the other version and add my changes**,
your changes since the last save are listed with tick boxes. Untick any you do not want, then
click **Use the other version and add the ticked changes**. Each ticked change is made again
on the other version. A change that no longer fits, for example because someone else gave
that locker away, is skipped, and a message names it.

Nothing is lost either way. The version you do not keep is saved in the **Locker Manager
backups** folder beside the file.

If the other version was saved by a newer version of Locker Manager, your computer cannot
replace it with yours. Choose **Keep the other version** (your version is kept as a backup
first), then update Locker Manager.

If a file is listed as a copy but really is a different file, click **This is not a copy**.

## Go back to an earlier version (restore a backup)

Every save keeps the version it replaced.

1. Click **Backups** at the bottom right.
2. Click a date on the left. The right side shows what restoring it would undo.
3. Click **Restore this backup…**, then **Yes, restore it**.

The version you had before restoring is kept as a backup too, so you can change your mind.
Only the person editing the file can restore.

If a restore cannot finish, nothing in your file is changed, and a message says why. For
example, it may tell you to try another backup, or that the file changed while you were
restoring.

A restore keeps two things from today's version: the PIN for codes (so going back to a
backup from before the PIN was set does not remove it), and the History, including every
record of codes being shown or printed. History is never taken away.

### If the school's file will not open

If Locker Manager says the file is damaged, use a backup instead.

1. Close the file if it is open, so you are on the first screen.
2. Click **Open a backup…**.
3. Choose a backup from the "Locker Manager backups" folder beside the school's file. The
   newest is at the bottom.
4. Locker Manager suggests putting it in place of the school's file. Click **Put it here**.

The damaged file is kept in the backups folder first, so nothing is thrown away.

## Change how long backups are kept

Go to **Settings**, then **Storage**. It shows where the data file is, and how many backups
are kept beside it and on this computer.

Every backup is kept for 1 day, then one an hour until 7 days old, then one a day until 99
days old, then one a week while there is room, and the backups folder is kept under 500 MB.
To change this, type new numbers and click **Save backup rules**. The rules are kept in the
data file, so every computer follows them. Named backups, such as "Before starting 2027",
are the last to go if a folder runs out of room.

Backups are compressed to about a third of the file's size, so more of them fit. Open them
through **Backups** in Locker Manager, not by double-clicking them.

Next to each place, Storage shows how far back its backups really go. When a large file
fills the 500 MB limit, Locker Manager keeps fewer backups for recent hours, then for recent
days, so the backups still reach back 99 days; a note says so. If even that is not enough, a
warning says the backups do not reach back 99 days. Either way, to keep more, raise **Keep
the backups folder under** if the drive has room, or move the data file (with its Locker
Manager backups folder) to a folder with more space.

## Close the file

Click **Close file** at the bottom right, or just close the window. Your changes are saved
and other staff can then edit.

Sometimes your last changes cannot be saved as you close, for example because the shared
folder cannot be reached, or two versions of the file are waiting to be sorted out. Locker
Manager keeps them as a backup on this computer, named "unsaved changes at close", and then
asks what to do. The box says **Your last changes have not been saved to the school's file
yet**.

- **Try again** tries to save once more.
- **Cancel** leaves the file open, with your changes still there.
- **Close anyway** closes the file. To get your changes back later, open the file and find
  that backup under **Backups**.

If the box says a backup could not be written on this computer either, do not choose
**Close anyway**. Free up some space on the computer, then choose **Try again**.

## Find a setting

At the top of **Settings**, type in **Search settings** (for example `PIN` or `labels`). Only
the tabs that cover it stay, and the first one opens.

## Set up your school

When you start a new school file, Locker Manager opens **Set up your school**. Each step
saves as you go, so you can stop at any time. Until you finish, **Set up your school** is
the first step in the **Getting started** list on Home.

1. **Your school**: the name, a short name for labels, colours, and the logo.
2. **Words you use**: pick the closest set (for example **Victorian government school**),
   then change any word. If your school says "Form" rather than "Homeroom", change it here
   and every screen, label and letter follows.
3. **Lockers**: add your areas, banks and lockers (see the next section).
4. **Locks**: check the kind of lock for each bank.
5. **Codes**: the rules every lock code must follow. The defaults suit most schools.
6. **Labels and letters**: choose the label sheets you buy. The standard letter is ready to
   use.
7. **Your file**: where the school's file is saved, and why it belongs in a shared folder.
8. **Done**: click **Finish set-up**.

To go back through these steps later, click **Guide**, then **Set-up steps**. You can also
change any of this in **Settings**.

## Add your school's logo

1. Go to **Settings**, then **School**.
2. Under **Logo**, click **Add logo…** and choose a PNG, JPEG or SVG picture.
3. Look at both pictures. The right-hand one is what prints on black-and-white labels.

If a yellow box says **Check the label version of your logo**, your logo has white lettering
that would vanish on white labels. The app has made a dark version: check it looks right.
If it does not, click **Use my own one-colour logo…** and choose a black-and-white version.

## Add lockers

If all your lockers are in one place and numbered 1, 2, 3 and so on, use **Add all your
lockers at once** in the **Lockers** set-up step. Type **How many lockers?**, the **First
number** and the **Kind of lock**, then click **Add lockers**. The app puts them in one area
called "All lockers" with one bank called "Bank 1"; click **Rename** to change either name.
Lockers you add later start with the same kind of lock.

**Add all your lockers at once** shows only while the file has no areas, and takes 1 to 2000
lockers. Once the file has an area, add more lockers as below.

Lockers belong to a **bank** (a row or wall), and banks belong to an **area** (a group with
a purpose, such as "Year 7 side").

1. Go to **Settings**, then the **Areas and lockers** tab.
2. Click **Add area**, type a name such as "Year 7 side", and click **Save**.
3. Beside the area, click **Add bank**, type a name such as "North wall", and click **Save**.
4. Beside the bank, click **Add lockers**.
5. Type the first and last numbers, and how many lockers are stacked in each column
   (for example 3: top, middle and bottom).
6. Check the picture: it shows exactly where each number will sit. Numbers that are already
   used show in red.
7. Click **Add 114 lockers** (the number matches your range).

## See your lockers

Click **Lockers** on the left. Each bank appears as it stands in the corridor. Every locker
says its state in words as well as colour: **In use**, **Spare**, **Reserved** or **Out**
(out of service). The key above the banks shows the colours. A locker that is reserved or out
of service says so even when a student still holds it, and shows their first name. A small
symbol marks an accessible locker, and another marks one that is out of service.

If a bank is wider than the window, a line above it says, for example, **More lockers to the
right**. Scroll sideways to see them.

Click a locker to see who holds it and its lock.

## Mark a locker out of service, reserve it, or change it

1. Click **Lockers** on the left, then click the locker.
2. Choose what to do:
   - **Out of service…**: type why (for example "door hinge broken"). It will not be given
     to anyone until you click **Back in service**.
   - **Reserve**: keeps it out of allocation, for example for staff or sports gear, until you
     click **Back in service**.
   - **Accessible**: tick it for a low, wide, or easy-to-reach locker. Students who need one
     get these first. To mark a student who needs one, find the student and tick **Needs an
     accessible locker** in their panel.
   - **Students who share it**: 2 for a shared locker.

## Renumber a locker

Locker numbers cannot be typed over, because that once left a school with one locker missing
and another listed twice. Use this only when the number plate on the door really changes.
To give a student a different locker, use **Move** instead.

1. Click **Lockers** on the left, then click the locker.
2. Click **Renumber…**, type the new number and why, and click **Renumber**.

## Remove a locker

Use this only for a locker that no longer exists, for example when a bank is taken out. A
broken locker that will be fixed should be marked **Out of service…** instead.

1. Click **Lockers** on the left, then click the locker.
2. Click **Remove…**, type why, and click **Remove**.

**Remove…** works only on an empty locker. If a student holds it, move them first. The
locker stays in the history, and its lock becomes a spare.

## Change the kind of lock

1. Go to **Settings**, then **Locks**.
2. **Usual lock** is used for new lockers. Choose it and click **Save usual lock**.
3. To change a whole bank, click **Change the lock for this bank**, choose the kind of lock,
   and click **Apply to N lockers**. Any codes those locks had are cleared, because they no longer apply.

To change the lock on one locker, use **Replace this lock…** in the locker's panel.

## Get an export from Compass

1. In Compass, open the student export your school uses for year levels (for example
   **Student Year Level Export**) for each year level that has lockers.
2. Save each file (CSV or Excel). One file per year level is fine.

Other student systems (Sentral, SIMON, Xuno, Synergetic, TASS, CASES21) work too: any export
with a student ID, first name and last name.

## Import students

1. Click **Students** on the left, then **Import students**.
2. Click **Choose files…** and pick your export files (you can pick several), or drag them in.
   You can also copy rows from Excel and paste them into the box on the right.
   Up to 20,000 rows are read from each file. If a file has more, or the rest of it cannot be
   checked, a yellow bar says **Some students may be missing from this import**. Possible
   leavers are then not listed for that import. If the list really is that long, split it into
   smaller files, for example one for each year level, and import them together. If it is not,
   open the file in Excel, save it as CSV and import the CSV file.
3. Click **Read the files**.
4. **Columns**: the app recognises Compass and most other systems and matches the columns.
   Check the highlighted row is the heading row; if not, click the right row. If a file holds
   one year level only (for example "Year 7 Export"), check the year in **Everyone in this
   file is year**.
5. **Check**: read the problems.
   - **Error**: the row is skipped (for example no student ID).
   - **Warning**: check it (for example a Year 8 student in the Year 7 file).
   - **Note**: for your information (for example names to check).
   Change how each Homeroom code shows (07A becomes 7A by itself).
   Tick **These files list every student in the school** only if they do.
6. **Compare and import**: three lists, and a line saying how many students are unchanged.
   - **New students** are ticked. A student whose year level looks wrong is not ticked:
     decide, then tick or leave them.
   - **Changed** shows exactly what changes (for example Homeroom 7B to 7D).
   - **Possible leavers** are in your file but not in this import. Nobody is removed:
     ticked students go on the Possible leavers list for you to check.
7. Click **Import N changes** (N is how many are ticked). A backup is kept first.

Next time you import the same export, the columns are remembered.

## Check names

Student systems give surnames in capitals. The app fixes most (McNair, O'Brien, Smith-Jones),
but not names it cannot be sure of: MacDonald or Macdonald, De La Rue or de la Rue, and
two-word surnames.

1. Click **Students**, then **Names to check**.
2. Click a student. The yellow box says what to check and shows the name as it is in the
   student system.
3. If the name is right, click **The spelling is right**. If not, correct it and click
   **Save name**. A name you correct is never changed by a later import. If a later import
   spells that student's name differently from your correction, the student goes back on
   **Names to check** so someone can decide which spelling is right.

## Possible leavers

1. Click **Students**, then **Possible leavers**.
2. Click a student and check with the office.
3. Click **Still enrolled** or **Has left**.

**Many leavers at once**, for example at the start of the year: click **Still enrolled** for
anyone who is staying, then click **Mark all as left…** above the list. The app says how many
students and lockers that covers, and asks before it does anything. Their lockers are freed, and
the locks go on **Locks to reset**. If you have searched, only the students your search found are
marked. Anyone whose record has changed since the list was shown is left as they are, and
the message says how many. **Undo** puts everyone back straight away.

Possible leavers are left out when you allocate lockers, unless you choose to include them.

## Students who never get a locker

1. Click **Students** and scroll to **Who never gets a locker**.
2. Click **Exclude a Homeroom or year level…**, enter the code (for example ZZZ) and why.

New school files already exclude Homeroom ZZZ ("not in a homeroom"). To exclude one student,
click them and choose **Never give a locker…**.

## Find a student or locker

Press **Ctrl+K** (on a Mac, **Cmd+K**), or click **Find** at the top (in a narrow window the
button is hidden, but Ctrl+K still works). Type part of a name or student ID, or a whole
locker number, lock serial or key number. Use the arrow keys and **Enter**, or click a result.

## See a student's code

1. Find the student (Ctrl+K).
2. In their panel, under **Locker**, click **Show code**.

The code shows for 30 seconds and then hides itself. Every time a code is shown, the app
records who saw it and when.

## Allocate lockers for the whole year

Do this after importing students.

1. Click **Lockers** on the left, then **Allocate lockers…**.
2. **Who goes where**: each line sends some students to an area. The app starts with one
   line per area, using the year levels set on that area (for example Year 7 to the Year 7
   side). Change or add lines if you need to.
3. **Usual order**: the usual choice is **Homeroom, then surname**, with **HUB** placed last.
   Every line uses it unless you give that line its own order (see below).
   In the year level, homeroom and **placed last** boxes, put a comma between entries, for
   example `7, 8`.
4. Click **Make a draft**. Check the summary: if any students did not fit, they are listed.
   Possible leavers are left out, and the screen says how many. Tick **Include possible
   leavers** if you want them to have lockers too, then make the draft again.
5. Look at the draft. To change two students' places, click one locker, then the other.
   A locker the draft cannot use says **In use**, **Reserved** or **Out**.
   **Back to the draft as made** undoes these changes and puts the draft back as the app
   made it.
6. If any locker in the draft takes a code, leave **Issue a code to each locker now** ticked.
   (Locks with no code, such as keyed locks, never show this.) Click **Give out … lockers**.

**If students did not fit**, a red box names them (the first 12). There are not enough lockers for them in
the areas their lines send them to. You can:

- add lockers (Settings, **Areas and lockers**),
- let two students share a locker (**Students who share it** on the Lockers screen),
- shorten the list, for example by changing a line so fewer students go to that area, or
- give out the lockers for everyone who fitted, then give the others a locker by hand (see
  **A new student arrives**).

Students on the **Who never gets a locker** list are skipped. If you change your mind straight
away, **Undo** (Ctrl+Z, or the History screen) puts everything back.

**Different areas, different orders.** Many schools keep lockers in more than one place: one
area for Year 7, one for Year 8, and a senior area for Years 10 to 12. Give each its own line.
If one area works differently, click **Give this line its own order** under its line. You can
then choose, for that line only, the order of students, the order of lockers, and the spare
lockers after each homeroom and at the end of each bank. For example, Year 7 can fill the
middle and bottom tiers first while the senior line keeps last year's lockers. **Use the usual
order** puts the line back. Accessible lockers first, and the homerooms placed last, stay the
same for the whole school. The app keeps each line's order for next year.

## Lock codes and their rules

Settings, **Lock codes**. The defaults never issue codes that are easy to guess or that lock
makers warn against: all the same number, three of one number, straight runs (1234),
repeated or doubled pairs (1212, 1122), years (1900 to 2099), one number away from 0 0 0 0,
and codes starting with 0. The box underneath shows how many codes the rules allow and ten
examples.

**Back to the recommended rules** puts the lock makers' advice back if the rules were changed.

**Code sets**: before a new year, click **Make the code set**. Every locker gets a code that
is never the same as its old one, plus spare codes for changes during the year. A set made while lockers are given out is marked **Kept for next year**: new students
during the year never use it, and it becomes next year's codes when you start next year.

## Add a student by hand

If a student is not in your import yet:

1. Click **Students**, then **Add a student…**. Or, on Home, click **New student**; when
   nothing is found, click **Add (their name) as a new student…**.
2. Type their student ID, first name and last name, then choose their year level and group,
   and click **Add student**.

The words Year level, Homeroom and Group follow your school's own words (Settings, **Words
we use**).

The next import matches them by **student ID**, so use the same ID your student system
uses. Their year level and group are then replaced by the student system's values.

## Change a student's year level or group

Find the student and change **Year level** and **Group** in their panel. The next import
replaces these with the student system's values.

Click **Save** to keep the change, or **Put back** to go back to what is stored.

If their locker is no longer on the right side for their year level, the app offers to
move them: click **Move to** and the locker number, or **Not now** to leave them where they are. After a
move the app shows the new code, as **Move…** does. If there is no spare locker on their
side, the message says so: use **Move…** when one is free.

**Settings, Year levels and homerooms** (the tab name follows your own words) sets the name
shown for each group, and which groups are **Placed last** when lockers are given out.

## A new student arrives

1. On Home, click **New student**, and find the student (import them first if they are not
   there yet).
2. The app suggests the first spare locker in their area. Click **Give this locker**.
3. The code shows straight away. Their letter has it too: use Save their letter as PDF in their panel, or Letters, New lockers and codes since the last letters.

## A student has left

1. On Home, click **Student has left**, and find the student.
2. Click **Confirm they have left**.

Their locker becomes a spare. Because they know its code, the lock goes on **Locks to reset**.
A student with no locker can be marked as left the same way, or with **Has left…** in their panel.

## Move or swap students

On Home, click **Move or swap**, find the student, and choose **Move to a spare locker** or
**Swap with another student**. Or find the student and, in their
panel, click **Move…** (choose the new locker) or **Swap…** (find the other student). A swap
shows both lockers before anything changes. Whole student records move, never just names. The codes change,
because each student knows their old locker's code, and the locks go on **Locks to reset**.

Marking a locker **Out of service** while a student holds it offers to move the student.

## A code has been shared, or forgotten

- **Forgotten**: find the student and click **Show code**.
- **Someone else knows it**: find the student, click **New code…**, and say why. The lock goes
  on **Locks to reset**.

**Fixed-code padlocks.** A fixed-code padlock's code comes with it and cannot change, so a
new code means a new padlock.

1. Put the new padlock on the locker.
2. Find the student and click **New code…**. On the Lockers screen, click the locker and
   then **Record a new padlock…**.
3. Type the code and, if you like, the serial from the padlock's tag. Click **Record the new
   padlock**. The box shows any serial on record; leaving it blank
   removes that serial.

If the old padlock was lost or cut off, or the new lock is a different kind, use **Replace
this lock…** instead, so the file says what happened to the old one.

A locker whose fixed padlock has no code yet shows **Record its code…** on the Lockers
screen. The old padlock's code stays in the history. Typing a code in is not counted as
showing it, but if your school uses a PIN, you need it to record a padlock. Like every
change, this needs the computer that is editing the file.

## Replace this lock

When one locker's lock is lost, cut off or swapped for another:

1. Click **Lockers** on the left, click the locker, then click **Replace this lock…**. The
   same button is in the student's panel.
2. Choose what happened to the old lock, and the kind of new lock. The box starts with the
   same kind and the same number of dials as the lock there now. Type its serial if you like.
3. Click **Replace the lock**.

What happens next depends on the new lock:

- **A lock whose code can be set**: set it to 0 0 0 0 before you put it on. If a student has
  the locker, the app issues a new code and shows it, and their letter is ready to print
  again. If not, the lock gets a code when someone is given the locker.
- **A fixed-code padlock**: type the code from its tag, or leave it blank and click **Record
  its code…** later. If your school uses a PIN, you need it to type a code in.
- **A keyed lock**: it starts with no key number and no keys out. Add them in the locker's
  panel.

The old lock and its code stay in the history, but the old code is never printed, and the
new lock on that locker is not given the same code. The old lock also leaves **Locks to
reset** and the **Key register**. Replaced the wrong one? Click **Undo**.

## Locks to reset

Home and the Lockers screen list every lock that needs a physical reset. Reset each lock to
0 0 0 0 with the master key, then click **Reset done**.

To do many at once:

- Tick each lock you have reset, or click **Tick all**.
- Click **Mark N as reset** (N is how many are ticked).
- Click **Print this list** to open the **Locks to reset** report, then print it or save it
  as a PDF to take round the lockers.

The list also shows any locker a student holds whose lock is on 0 0 0 0 with no code yet,
for example after giving out lockers without **Issue a code now**. That lock needs no reset
and has no tick box: click **Issue a code**, then print the student's letter. The printed
**Locks to reset** report leaves these out, because there is nothing to do at the lock.

On the Lockers screen the list is folded to one line. Click **Show** to open it.

## Undo a mistake

Press **Ctrl+Z** (Cmd+Z on a Mac) to undo the last change, and **Ctrl+Shift+Z** or **Ctrl+Y**
to redo it.
The History screen also has **Undo** and **Redo** buttons, and lists every change: who made
it, on which computer, and when. Up to 50 changes can be undone while the file is open (fewer
in a very large file). Setting or changing the PIN clears the list of changes to undo.

To find a change, type in the search box at the top of History: part of a student's name,
the name of the person who made it, a word from the reason, or a whole locker number. Students marked
as left together are one line: search for any of them by name to find it.

**Put one student or locker back**: on the History screen, find the change and click **Put
back to before this…** under the student's or locker's name. The app finds that record in the
backup from just before the change and shows what would change. Click **Put it back**. Only
that record's own details change; lockers given out, codes and history stay as they are.

## Print locker labels

1. Click **Labels** in the left-hand menu.
2. Under **Which labels**, choose every locker, one Homeroom, one bank, chosen locker numbers
   (for example `1-10, 15`), lockers changed since the last print, or spare lockers only.
   "Changed since the last print" is worked out locker by locker: it lists every locker whose
   label would now read differently from the last label printed for that locker, such as a
   new holder, a corrected name, a new preferred name or a new Homeroom.
3. Check the preview on the right. It is the real sheet, exactly as it will print, before
   your printer nudge moves it.
4. Click **Save as PDF…** (best) or **Print…**.
5. In the print window, check the paper size is **A4** (or **US Letter** for US Letter
   sheets), and choose **Actual size** (or 100%) if it is offered. Never choose
   **Fit to page**: it shrinks everything and the labels will not line up.

**Part-used sheet**: set **Start at label** to the first empty label (1 is the top-left).
Label makers advise against putting a part-used sheet back through a laser printer, because
the backing can lift and jam. Use a fresh sheet if you can.

**Names too long to fit**: the app shrinks long names, then breaks them over two lines. If a
name still does not fit, a yellow message lists it. Give the student a shorter preferred name,
or make the smallest size in the layout smaller.

## Choose and measure your label sheets

The app knows the common Avery sheets (L7163 is the usual 14 per sheet). Boxes vary, and
labels printed to the published figures can come out a millimetre or two low.

1. Go to **Settings**, then **Labels**.
2. Under **Label sheets**, choose the code printed on your box.
3. Open **Measure your sheet**. With a steel ruler, measure from the top edge of the paper to
   the top of the first row, and to the top of the last row. Do the same from the left edge
   for the first and last columns.
4. Click **Work out the numbers**, then **Save measurements**.

**Back to the published figures** undoes your measurements.

## Line up your printer (calibration page)

Most printers shift everything slightly. You fix this once per printer.

1. In **Settings**, **Labels**, click **Calibration page…** and save the PDF.
2. Print it on plain paper at **Actual size**. The bar on the page must measure exactly
   100 mm. If it does not, the printer is shrinking the page.
3. Lay the printout on a sheet of labels and hold both up to a window.
4. Read the rulers near the top and left edges (they count millimetres from the edge of the
   paper). If the printed outlines sit 1 mm to the right of the real
   labels, the nudge right is **-1**. If they sit 1 mm low, the nudge down is **-1**.
5. Type the printer's name (for example "Office laser"), set the nudges, and click **Save**.
6. To check, click **Change** beside the printer, then **Calibration page…** again. The new
   page includes the nudge.

When you print labels, choose that printer under **Printer nudge**.

## Change the label layout

In **Settings**, **Labels**, **Label layout** shows the first locker, enlarged.

- **Move** a box by dragging it. **Resize** it by dragging its bottom-right corner.
  Everything snaps to half a millimetre.
- Click a box (or its name in the list) to change its position, sizes, line-up and boldness
  by typing numbers.
- **Add…** puts back the logo, a line, a QR code or your own text. **Remove** takes one away.
- The dashed line is the **clear edge**: nothing prints closer to the edge of the label than
  this, so a slightly misaligned printer never cuts anything off.
- **Logo**: one colour suits black-and-white printers. Colour uses your full logo.
- **Start again from the standard layout** undoes all of your changes to the layout.

**QR code** (optional): add one from **Add…**. It holds only a short code for the locker,
never a name or a lock code. Scanning it on a computer with Locker Manager and the school's
file open goes straight to that locker, which helps maintenance staff.

## Print letters

Each student with a locker gets a one-page letter with their locker number and code.

1. Click **Letters** in the left-hand menu.
2. Under **Which letters**, choose every student, one Homeroom, one bank, chosen locker
   numbers, or **New lockers and codes since the last letters**.
3. Check the preview. Use **Next** and **Previous** to look through the letters. Codes show
   as dots on screen; the real codes are in the PDF.
4. Wait for **Every letter fits on one page.**
5. Click **Save as PDF…** (best) or **Print…**. Check the paper size is **A4** (unless you
   chose US Letter) and print at **Actual size** (100%).

Letters are made 25 at a time. A progress bar shows how far along they are, and **Cancel**
stops it.

After you allocate lockers, **Print labels** and **Print letters** buttons take you here. After an
import that added students, **Give out lockers now** takes you to Allocate.

**Letters with codes print only while the file is open for editing.** Letters for locks
with no code can be printed from any computer. Every code that is printed is
recorded in the history with your name. If someone else is editing, wait until they close
the file. When you click **Print…**, the codes are recorded before the print window opens.
If you cancel, the history notes that the letters were not printed, and the codes stay
recorded.

**Held back**: a letter is held back while its lock still needs sorting out, for example
when it needs a new code or must be reset first. The yellow message lists them. Deal with
them under **Locks to reset** on Home, then print their letters.

**Spare lockers never get a letter.**

**One student's letter**: find the student, then click **Save their letter as PDF…** in
their panel.

## Change the letter

Go to **Settings**, then **Letters**.

**A letter is built from sections**, top to bottom: a heading band, a colour stripe, the
student's name, locker and code, then blocks of words and pictures. You choose the sections
and write the words. The app does the layout. This keeps **every letter to exactly one
page**, so each student's letter comes off the printer on its own sheet. If any letter would
run onto a second page, the app names it and prints nothing until you shorten it.

1. Click a section in the list to change it. The preview updates as you type.
2. **Show this section for** decides which students see it. For example, **Set your code**
   is only for locks whose code can be set, and **Your key** only for keyed locks.
3. In **Words**:
   - a blank line starts a new paragraph
   - start a line with `-` for a bullet point, or `1.` for a numbered step
   - put `**two stars**` around words to make them bold
   - click a detail, such as **Locker number**, to put each student's own detail in
4. Use the arrows to move a section up or down. **Add a section…** adds one.
5. Click **Check every letter fits**, then **Save the letter**.

At the top of the letter settings:

- **Paper**: **A4**, or **US Letter** if your school buys that paper.
- **Colour**: choose **Black and white** if your printer has no colour. Colour headings and
  the coloured band print faint grey on a black-and-white printer.

**Start again from the standard letter** undoes all your changes. The standard letter has
no footer or credit line: your school's name is the only sign-off.

## Add pictures to letters

The app comes with no pictures. To show the steps from your lock maker's instructions:

1. In **Settings**, **Letters**, click **Add a picture…** and choose a PNG, JPEG or SVG file
   (up to 3 MB).
2. Click a section of words, choose the picture under **Picture**, and choose its side and
   width.

## Letters in other languages

1. In **Settings**, **Letters**, under **Languages**, type the language name (for example
   Tiếng Việt) and a short code (for example `vi`), then click **Add**.
2. Click the language under **Words in:** and type the words for each section. Words you
   leave empty are printed in English.
3. Set a student's language in their panel on the Students screen (**Letter in…**).
4. When printing, choose one language for everyone, or **Each student's own language**.

## Lists and reports

Click **Reports** in the left-hand menu, then choose a report:

- **Group lists for teachers**: each Homeroom on its own page. No codes.
- **Master list with codes**: every locker, student and code.
- **Lockers by bank**: every locker, including spares and those out of service.
- **Locks to reset**: a tick list for whoever has the master key. Tick **Include the new
  codes** if they need to set locks to new codes.
- **End-of-year reset checklist**: each Homeroom on its own page, so students can reset their
  own lock to 0 0 0 0 on their last day.
- **Sign-off sheet**: students sign that they received their letter.
- **Key register**: keyed locks and keys not yet returned.
- **Changes since a date**: everything changed in the file since a date you choose.

Then click **Save as PDF…**, **Print…**, **Excel…** or **CSV…**.

**Reports with codes** are marked CONFIDENTIAL. Tick **I understand** first. They print
only while the file is open for editing, because every code printed or exported is
recorded. Keep the paper locked away and shred it when finished.

## Export the whole file

At the bottom of **Reports**, **Export the whole file…** saves everything in one Excel
workbook: a summary of lockers, then a sheet for each part of the file. Keep it as an
archive, or use it to move to another system.

Lock codes are left out unless you tick **Include lock codes**. With codes, the workbook is
CONFIDENTIAL and every code is recorded. Without codes, the workbook also leaves out the PIN
and the other privacy settings, and the numbers the code sets were made from.

**To make a new data file from an export**: close the open file, then on the Welcome screen
click **Make a new file from it…**. Choose the workbook, then where to save the new file.
The workbook is never changed. If the export had no codes, every lock is marked as needing a
new code, and the new file has no PIN: set one again in **Settings**, **Privacy**.
**Hide codes after** also goes back to 30 seconds in the new file, because an export without
codes leaves out all the privacy settings.

## Start next year

Moving to next year is the riskiest job of the year, so the app walks you through it. Your
progress is kept in the file, so you can stop and carry on later, or someone else can.

On Home, click **Start next year**, then **Begin**. Use **Next** and **Back** to move
between steps.

1. **Before the last day**: save the end-of-year reset checklist and print it. On their last
   day, students empty their locker and turn every dial to 0 0 0 0 in Homeroom, and the
   teacher ticks each one. This takes minutes; resetting every lock with the master key
   takes a full day.
2. **Record locks students reset**: for each Homeroom, untick any lock that was not reset,
   then click the button. Those locks now have no code.
3. **Check everything**: read the list. Nothing changes yet.
4. **Archive this year**: type the words shown (for example `START 2027`), then click
   **Archive 2026 and start 2027**. Every student's locker is given back, this year becomes read-only history,
   and next year starts. A backup called "Before starting 2027" is kept first. Locks still
   on a student's code go on **Locks to reset**.
5. **Move students up (optional)**: most schools skip this and import instead. If your
   school keeps the same students, choose the last year level and click **Move everyone up**.
   The app says what will happen and asks before it does anything.
6. **Import next year's students**: the usual import. Then go to **Students**, **Possible
   leavers**, and use **Mark all as left…** for those who have gone.
7. **Codes for next year**: click **Make the code set** if there is not one already.
8. **Give out lockers**: the usual allocation.
9. **Print labels and letters**.
10. **Reset the remaining locks** with the master key, then click **Finish**.

**If something goes wrong**: press Ctrl+Z straight after archiving, or restore the backup
called "Before starting 2027" from **Backups** in the bar at the bottom.

## Keys

For lockers with keyed locks, click the locker on the Lockers screen.

- Type the **Key number** and click **Save**.
- To record a key given out, returned, lost, replaced or charged for, choose what happened,
  add a note if you like, and click **Record**. It is recorded against the student who has
  the locker.
- The panel shows how many keys are out. The **Key register** report lists every keyed lock
  and every key not yet returned.

## Needs attention

Home lists everything that needs looking at: students without a locker, possible leavers,
names to check, locks waiting for a reset, letters not yet printed, spare codes running
low, and locks that share a code. Where a line has a button, click it to go where it is
fixed; locks waiting for a reset are listed under **Locks to reset** further down Home.
**Letters not yet printed** appears only after letters have been printed once.
When the list is empty, Home says **Nothing needs attention**.

## Protect codes with a PIN

1. Go to **Settings**, then **Privacy**.
2. Type a PIN of 4 to 8 digits twice, then click **Set the PIN**.

From then on, anyone who shows, prints or exports a code is asked for the PIN first, on
every computer. After the PIN, codes can be shown for 10 minutes on that computer.

After five wrong PINs in a row, the app waits 30 seconds before you can try again. Closing the
file or the app, or using a practice copy, does not skip the wait or start the count again. If your
IT team requires a PIN, Settings, Privacy says **Required by your IT team** and the PIN can
be changed but not removed.

To change or remove the PIN, type the current PIN first. Keep the PIN somewhere safe, for
example with the master key: if it is forgotten, codes cannot be shown.

The PIN keeps codes away from casual eyes. It is not strong protection against someone who
copies the data file and sets out to break into it.

**How long codes stay on screen**: in **Privacy**, choose **Hide codes after** (30 seconds
unless changed).

## Text size, dark mode and high contrast

Go to **Settings**, then **This computer**. These choices are for this computer only.

- **Light or dark**: follow the computer, or always light, or always dark.
- **Text size**: up to 200%. At large sizes the menu moves to the top of the window.
- **Contrast**: **High** makes text and lines darker (or brighter in dark mode).

**Updates** are on the same tab: whether updates install by themselves, and whether to get
test versions. Settings marked **Set by your IT team** cannot be changed here.

## Use the keyboard

You can do your work without a mouse.

- **Tab** moves to the next button or box, and **Shift+Tab** goes back. **Enter** presses it.
- Press **Tab** when the window has just opened to reach **Skip to main content**, which
  jumps past the top bar and the menu.
- On the **Lockers** screen, **Tab** goes to each bank once. Use the arrow keys to move from
  locker to locker, and **Enter** to open one.
- In a row of tabs, such as **Enrolled** and **Possible leavers** on the Students screen, or
  the list on the Settings screen, use the arrow keys.
- When a locker's or student's details are open, **Esc** closes them and takes you back to
  where you were. While you are typing in a box, **Esc** leaves them open, so nothing you have
  typed is lost.
- In an import, **Tab** to the row numbers, move with the arrow keys and press **Enter** to
  choose the heading row.
- **Ctrl+K** (Cmd+K on a Mac) finds a student or locker. **Ctrl+Z** undoes.

## Practise on a copy

To train someone, or to try something without risk:

1. Open your school's file.
2. On Home, click **Practise on a copy**.

A **PRACTICE** sign shows at the top. The copy lives on this computer only, and nothing done
in it reaches your school's file. Click **Close file** to finish. Starting practice again
makes a fresh copy.

Codes stay locked on a computer that is not editing, so a practice copy made there has no
codes. A copy made by the person editing keeps the codes, and the school's file records
that it was made.

## Share your set-up with another school

In **Settings**, **School**, under **Share your set-up**:

- **Save a settings file…** saves your words, code rules, lock settings, label sheets and
  layout, printer nudges, letter and pictures, import options and saved column matches. It has no students, lockers, codes, PIN or
  history.
- **Use a settings file…** puts another school's set-up into your file. Its pictures are
  added; your students, lockers and codes are not touched. Press Ctrl+Z straight away to
  undo it.

## If Locker Manager will not start

If a new version stops before it opens twice in a row, Locker Manager shows a page instead
of trying again. Your school's file is safe. The page has links to try again, to download
the previous version, and to open this computer's backups folder. Tell your IT team.
Backups ending in `.lockers.gz` are compressed: unzip one (double-click it on a Mac, or use
a tool such as 7-Zip on Windows) to get a `.lockers` file you can open.
