# Pixel Pet (电子宠物)

A classic pixel pet in a retro handheld shell with hand-drawn living scenes, following all four NextTodo themes and light/dark schemes. Raise a cat, dog, rabbit, penguin or dino from an egg: feed, water, play, clean, heal, evolve and play mini-games.

## Interface

- The status panel sits above the console with the same shell outline as the device: tap the name to rename anytime; the button on its right archives the current pet into history and starts a new adoption, and turns into "Revive" when the pet has passed away, then back to "Replace" after revival.
- A date/time clock (`YYYY-MM-DD HH:MM`) sits centered at the top of the console, styled like the PIXEL PET label.
- Below the console is a history bar (same outline and width as the status panel): it shows the 3 most recent saves, each restorable or deletable. A freshly restored pet won't be re-archived when switching records within 5 minutes.
- No D-pad or A/B buttons; the screen is taller and the eight action buttons (meal, snack, water, play, clean, shot, sleep, game) live at the bottom of the screen.
- A rich pixel scene with sky, clouds, sun and moon following real time, grass, flowers and per-species props. The whole land area between the horizon and the action bar is clickable: tap anywhere and the pet walks there.
- Species-specific motion: dogs run on four legs, rabbits hop, penguins waddle, cats strut, dinos stomp. Active species move more often, faster and consume energy quicker; calm ones are the opposite.
- All colours come from `--nt-*` theme variables; default, plain, paper and glass themes plus light/dark schemes are followed automatically, with no page background of its own.

## How to play

- Tap the egg to hatch, pick a buddy, type a name; tap the name above the console to rename later.
- Meal/snack/water/play/shot open a second menu with different effects and animations; sleep/wake shows Zzz, petting shows hearts.
- Species traits matter: dogs and rabbits are lively (faster consumption and movement); penguins, cats and dinos are calm.
- Schedule: automatic wake-up at 07:00 and bedtime at 22:00, with much slower consumption while asleep. If woken manually at night, the pet dozes off again after 5 minutes without interaction.
- Health reaching zero means it leaves; revive it, or replace it — the old pet is archived and can be restored from the history bar at any time. Switching records within 5 minutes of a restore won't re-archive it.
- Five distinct stages (elders have grey brows and beard); rock-paper-scissors and memory games raise the bond, and a higher bond reduces sickness.

## Settings

One switch only: **Popup reminders** (on by default). Settings follow NextTodo's native style: rounded card rows with descriptions below each card. When on, you get reminder cards on evolution, play time, hunger, thirst, sickness, wake-up/bedtime or near-death; hungry notifications have a "feed" action. The "Show in Next up" toggle is provided by NextTodo's own panel switch (on by default).

## Data and permissions

- State lives in `nt.storage` keys `pet`, `petHistory` and `settings`, synced across devices; old data is migrated automatically.
- Only the notification permission is used; your tasks are never read or changed, and no reminders are sent while the switch is off.
- Hunger, sickness, evolution and the sleep schedule settle from elapsed time.
