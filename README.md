# @4ccool/dsh-delete-session

Adds a **删除会话 / Delete session** action to a session's context menu, directly below the built-in **归档会话 / Archive session** action.

## What it does

- The menu item reuses the host's "Delete workspace" glyph and red `danger` presentation, so it matches the destructive actions DSH already ships.
- Clicking it opens a small confirmation dialog. Confirming permanently deletes the session: its stored conversation log, its workspace membership, and its pin. The row disappears from the sidebar immediately, and the deletion cannot be undone.
- The session is archived first, so the shipped archived-session gate blocks any still-open tab of that session from starting new turns.
- A session with running work (an active turn, job, subagent, or schedule) is refused with an explanatory message. Stop its work first, then delete it.

## Usage

1. Right-click a session row in the sidebar.
2. Choose **删除会话 / Delete session** below **归档会话 / Archive session**.
3. Confirm the dialog.

Turning the plugin off removes the menu item; it never deletes anything on its own.

## Notes and limitations

- Deletion is scoped to the session storage of the JSONL persistence backend that Desktop uses; an unrecognized storage layout is refused rather than guessed at.
- This DSH version keeps Agents resident for the whole process, so a session that was live in memory stays registered until the app restarts. Its sidebar row is removed immediately through the forwarded `api-session/removed` event; if the page reconnects and re-lists sessions before the app restarts, the row can reappear once and is gone for good after a restart.
- Derived data (the projection cache and the session search index) reconciles itself against the persistence listing; the deleted session disappears from search results automatically.

## 中文说明

在会话右键菜单的“归档会话”正下方添加红色的“删除会话”操作，图标与“删除工作区”一致。点击后弹出确认框，确认后**永久删除**该会话：会话日志文件、工作区归属与置顶标记全部清除，侧边栏条目立即消失，无法撤销。

- 正在运行任务的会话（进行中的回合、作业、子代理、定时任务）会被拒绝删除，请先停止任务。
- 会话在删除前会先进入归档状态：若该会话仍打开在标签页中，系统门控会阻止它继续产生新内容。
- 当前 DSH 版本会让代理常驻内存，因此曾处于活跃状态的会话条目在应用重启前若因页面重连重新列出，可能短暂重现一次；重启应用后彻底消失。

## Install from the plugin market

Open **Plugins** → **Experimental** → enable **Custom plugin index**, then add an index source that lists this package and install it from the **Discover** tab.

## License

MIT
