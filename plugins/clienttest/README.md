# clienttest

A checklist for the BDSX features that only a real Minecraft client can exercise: the login packet, packet hooks on
a live connection, player events, forms, on-screen text and disconnecting a client. The automated tests of this
port run without a client, so these are the parts that still need a person to join.

The plugin is loaded with the server like every folder in `plugins/`. Until someone runs `clienttest start` it only
remembers logins, joins and leaves; the gameplay listeners are installed by the first `start`.

## How to run it

1. Start the server (`bdsx.bat`) and join it with Minecraft 1.26.66.
2. In the server console, run `clienttest start`. It picks the first real player that is online.
   In the game an operator can run `/clienttest start` instead (`op <name>` in the console first).
3. Do what the chat tells you: say something, jump, sneak, mine and place a block, throw a snowball and so on.
   The items you need are given to you. Each check is announced in chat and in the console as it passes.
4. Run `clienttest ui`. Chat text, a title, an action bar, a toast, a sidebar and a boss bar are shown, and four
   seconds later a form asks which of them you saw.
5. Run `clienttest kick`. The server disconnects you; this checks `disconnectClient`, `networkDisconnected` and
   `playerLeft`, and writes the report.

| Command                     | What it does                                                        |
| --------------------------- | ------------------------------------------------------------------- |
| `clienttest start [player]` | Starts a new run for the player (default: you, or the first online) |
| `clienttest status`         | Lists every check with its result                                   |
| `clienttest todo`           | Shows what is left to do                                            |
| `clienttest ui`             | Runs the on-screen text and form checks                             |
| `clienttest kick`           | Disconnects the player to check the leave events                    |
| `clienttest report`         | Writes the report now                                               |
| `clienttest stop`           | Writes the report and ends the run                                  |
| `clienttest selftest`       | Runs the list against a simulated player (no client needed)         |

## The report

`clienttest-report.json` is written to the project folder when the player leaves, on `report` and `stop`, and when
the server closes. It lists each check as `pass`, `fail`, `pending` or `skip`.

The file is meant to be shared, for example in an issue: it holds no player name, address or XUID, and it leaves
out what was typed in chat and in commands.

## What is checked

| Group   | Checks                                                                                                                                                                                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| network | Login packet with its connection request, the identity of the login (`getCertificate()`), `getAddress()`, `Player.getXuid()`, `playerJoin`, `packetRaw`, `packetAfter`, `packetSend`, `packetSendRaw`                                                                  |
| action  | chat (`packetBefore`), `command`, `playerJump`, `entitySneak`, `blockDestructionStart`, `attackBlock`, `blockDestroy`, `blockPlace`, `itemUseOnBlock`, `blockInteractedWith`, `itemUse`, `playerDropItem`, `playerPickupItem`, `playerInventoryChange`, `playerAttack` |
| action  | optional: `chestOpen`, `entityHurt`, `playerRespawn`                                                                                                                                                                                                                   |
| display | form request and response, `sendMessage`, `sendTitle` (title and subtitle), `sendActionbar`, `sendToastRequest`, `setFakeScoreboard`, `setBossBar`                                                                                                                     |
| leave   | `disconnectClient`, `networkDisconnected`, `playerLeft`                                                                                                                                                                                                                |

`clienttest selftest` and `example_and_test/clienttest-plugin.test.ts` drive the list with a simulated player. They
prove that the plugin loads and reports; the checks that need a connection are marked `skip` there.

The stock `index.ts` also loads the examples in `example_and_test`, and they take part in what you do: one of them
cancels every second item drop, so an item you drop can come back once. Drop it again.

## Removing it

Delete this folder, remove the `@bdsx/clienttest` line from `dependencies` in the project's `package.json`, and run
`npm i`.

## 日本語

実際のクライアントが接続しないと確認できない BDSX の機能（ログインパケット、接続中のパケットフック、プレイヤーイベント、
フォーム、画面表示、切断）を順番に確認するためのプラグインです。

1. サーバーを起動し（`bdsx.bat`）、Minecraft 1.26.66 で参加します。
2. サーバーのコンソールで `clienttest start` を実行します（ゲーム内ならオペレーター権限で `/clienttest start`）。
3. チャットに出る指示どおりに操作します（発言・ジャンプ・スニーク・ブロックの破壊と設置・雪玉を投げる など）。
   必要なアイテムは自動で配られ、合格した項目はチャットとコンソールに表示されます。
4. `clienttest ui` を実行します。チャット・タイトル・アクションバー・トースト・サイドバー・ボスバーが表示され、
   4 秒後に「どれが見えたか」を答えるフォームが開きます。
5. `clienttest kick` を実行します。サーバー側から切断され、退出時のイベントが確認されてレポートが書き出されます。

結果はプロジェクトフォルダーの `clienttest-report.json` に保存されます。プレイヤー名・アドレス・XUID・チャットや
コマンドの内容は含まれないので、そのまま共有できます。
