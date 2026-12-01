# [A] 新しいドメインへ移す手順（pet.shiokonbu.com → 新ドメイン）

2026-12-01 作成。**まだ移していません。** ドメイン名と切りかえの日は Nori さんが決める。

## いまの形（2026-12-01）

| もの | いま | 移すときに困ること |
|---|---|---|
| ページの置き場所 | GitHub Pages（Actions で公開、`pages.yml`） | GitHub Pages は古いURLから新しいURLへの 301（「引っ越しました」の正式な合図）を出せない |
| DNS | さくらのレンタルサーバ「ドメイン/SSL」→ pet.shiokonbu.com（pet 専用ゾーン、A が GitHub の 4つ） | 古いドメインは、さくらの .htaccess で 301 を出せる（URLごと・クエリつき） |
| ドメインの書きこみ | 生成スクリプトは `tools/siteconf.py` の1か所。手書きのファイル（index.html・ga.js・app.js・facility.js・webmcp.js・404.html・booking/Code.gs・CNAME・テスト）と生成のページ約1,500枚は `python3 tools/domain.py switch <新ドメイン>` と `gen_areas.py` でまとめて変わる | なし（2026-12-01 の PR で準備済み） |
| 予約のしくみ（Apps Script） | `CONFIG.SITE_URL`・`PAGE_URL`・`FAC_REC_BASE`、メールの文 | 貼り直しが要る。送ったメールの `/go/` のリンクは古いドメインの 301 で生きる |
| 場所の入力候補のキー | pet.shiokonbu.com からだけ動く制限 | **新ドメインを先に足さないと、切りかえた瞬間に候補が出なくなる** |
| 端末に覚えたこと | 運営者の印（`?staff=1`）・選んだ県・場所 | ドメインごとなので消える。運営者は新ドメインで `?staff=1` を開き直す |
| 広告・解析 | GA4 の2つ（総合・pet）、Meta・Yahoo のタグ | GA は `ga.js` が新ドメインで動く。Meta のドメイン認証・広告の最終URLは新ドメインで直す |

## 決めること（Nori さん）

1. ドメイン名（例：`.com` か `.jp`。短く、ペットのくらし窓口と分かるもの）。
2. 切りかえの日。移したあと 2〜6 週間は検索の表示が一時的に下がることが多い。12/15 の目標（表示 1日10万）の判定のあとをすすめる。

## 手順

### 1. 買う（Nori さん・5分）

- さくらの会員メニュー → ドメイン取得 → 決めた名前を買う（DNS もいつもの画面で触れる）。
- 買ったら、このスレッドに「買った：<ドメイン>」とだけ書く。

### 2. 前の準備（AI と Mac。切りかえの3日前まで）

- Search Console に新ドメインを「URL プレフィックス」で足す。確認は HTML ファイル（AI がリポジトリに置く）で、DNS の作業はいらない。Bing は Search Console から取りこむ。
- 場所の入力候補のキー（Google Cloud の「認証情報」→ ブラウザ用のキー → ウェブサイトの制限）に `https://<新ドメイン>/*` を**足す**（古いのは消さない）。Mac のブラウザで AI が行う。だめなら Nori さんに1か所だけお願いする。
- AI が PR を作る：`python3 tools/domain.py switch <新ドメイン>` → `python3 tools/gen_areas.py .` → `seo_check.py` → `rules_check.py` → `node tools/phone_check.cjs --changed`。**マージはまだしない。**
- `tools/redirect/.htaccess`（PR で自動でできる）を、さくらの古いドメインの公開フォルダに置く準備（Mac から FTP か、さくらのファイルマネージャー）。

### 3. 切りかえ（夜中の人が少ない時間、1時間ほど）

順番どおりにする。古いURLが開きにくいのは 2〜4 のあいだ（数分〜1時間）だけ。

1. **新ドメインの DNS（Nori さん）**：さくら → ドメイン/SSL → <新ドメイン> → DNS レコード：A を 4つ `185.199.108.153`・`185.199.109.153`・`185.199.110.153`・`185.199.111.153`、`www` の CNAME を `nori-silver.github.io.`。
2. **PR をマージ**（Mac）。公開を待つ。
3. **GitHub の向き先（Mac か Nori さん）**：pet-lp → Settings → Pages → Custom domain に新ドメインを入れて Save。証明書が出たら Enforce HTTPS に印。
4. **古いドメインを転送に（Nori さん）**：さくら → ドメイン/SSL → pet.shiokonbu.com → DNS の A を、さくらのサーバの IP（コントロールパネルの「サーバ情報」に出ている数字）に替え、公開フォルダに `.htaccess` を置き、「無料SSL」を申し込む。
5. **Apps Script を貼り直す**（Mac か Nori さん）：リポジトリの `booking/Code.gs` を貼り、「デプロイを管理」→ いまのデプロイを編集 → 新しいバージョン（URL は変わらない）。
6. **確かめる（AI）**：古いURL 10本（トップ・県・病院・ガイド・`/go/?a=...`・`sitemap.xml`・`robots.txt`）が 301 で同じパスの新ドメインへ行くか。新ドメインで、場所の入力候補・候補カード・問い合わせ（見本の画面で送らずに）・解析のリアルタイム。

### 4. 検索に知らせる（Mac。切りかえの当日）

- Search Console：古い pet.shiokonbu.com のプロパティ → 設定 → アドレス変更 → 新ドメインを選ぶ。新ドメインにサイトマップ `sitemap_index.xml` を送る。
- Bing Webmaster：サイトの移動。IndexNow はふだんどおり（鍵のファイルはそのまま新ドメインに出る）。
- 運営者の端末で `https://<新ドメイン>/?staff=1` を開き直す。

### 5. あとで（AI。1〜4週間）

- X・Instagram のプロフィールのURL、Meta のドメイン認証・広告の最終URL、Google Ads の最終URL を新ドメインに。
- 提携先へは、移したことだけのメールは送らない（ラリーを増やさない）。次の自然な連絡の署名から新ドメインにする。古いリンクは 301 で生きる。
- 毎週月曜：Search Console で、古いドメインの表示が減り新ドメインが増えているかを見る。

## 古いドメインは消さない

- `pet.shiokonbu.com` の転送（さくらの `.htaccess`）は**ずっと残す**。送ったメール・提携先のサイト・SNS のリンクがここを通る。少なくとも1年、できればずっと。
- shiokonbu.com 本体は変えない。

## 元に戻す

- さくらで pet.shiokonbu.com の A を GitHub の 4つに戻し、GitHub の Custom domain を pet.shiokonbu.com に戻し、`python3 tools/domain.py switch pet.shiokonbu.com` の PR をマージする。
- Search Console のアドレス変更は取り消せる（同じ画面で「移転をキャンセル」）。

## 同時にしないこと

- 置き場所の引っ越し（GitHub Pages → Cloudflare Pages、`docs/hosting-cloudflare.md`）とドメインの引っ越しは**別の日**にする。2つ一度に変えると、何が原因で下がったか分からなくなる。
