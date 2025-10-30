# Health Calculator MCP Server

健康管理データを記録・分析するMCPサーバー。Claude DesktopやHTTP API経由で利用可能です。

## 機能

- **活動記録**: 自然言語で活動内容を入力（例: "ジョギング30分"）
- **食事記録**: カロリー摂取量を記録
- **燃費計算**: 摂取カロリーに対して獲得したkmを計算し、エネルギー効率をランク評価

## セットアップ

### 1. 依存関係のインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env`ファイルを作成してください（`.env.example`を参考に）：

```bash
cp .env.example .env
```

以下の情報を入力：
- `SUPABASE_URL`: Supabaseプロジェクトの URL
- `SUPABASE_ANON_KEY`: Supabaseの匿名キー
- `ANTHROPIC_API_KEY`: Anthropic Claude APIキー

### 3. Supabaseテーブルの作成

以下の2つのテーブルを作成してください：

**activities テーブル**
```sql
CREATE TABLE activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  km_earned NUMERIC NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
```

**meals テーブル**
```sql
CREATE TABLE meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date TEXT NOT NULL,
  calories INTEGER NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## 利用方法

### HTTP APIモード（Raycast用）

```bash
npm run dev
```

サーバーがポート3000で起動します。

**エンドポイント:**
- `GET /` - ヘルスチェック
- `POST /api/activity` - 活動を記録（`{ "input": "ジョギング30分" }`）
- `POST /api/meal` - 食事を記録（`{ "calories": 500 }`）
- `GET /api/efficiency` - 今日の燃費を取得
- `GET /api/today` - 今日のデータ全取得

### MCPサーバーモード（Claude Desktop用）

#### ステップ1: MCPサーバーの起動確認

```bash
npm run mcp
```

コンソールに以下が表示されれば成功：
```
🚀 Starting MCP Server (stdio mode)
```

#### ステップ2: Claude Desktopの設定

**macOS:**

1. Claude Desktopを開く
2. メニューから「Claude」→「Preferences」を選択
3. 「Developer」タブを選択
4. 「Edit Config」をクリック
5. 以下の設定を追加（既存の設定とマージ）：

```json
{
  "mcpServers": {
    "health-calculator": {
      "command": "npx",
      "args": [
        "tsx",
        "/Users/yukikoga/src/github.com/gatchan0807/tokyo-ai-hackathon/server/src/index.ts",
        "--mcp"
      ],
      "env": {
        "SUPABASE_URL": "your_supabase_url",
        "SUPABASE_ANON_KEY": "your_anon_key",
        "ANTHROPIC_API_KEY": "your_api_key"
      }
    }
  }
}
```

⚠️ **注意**:
- `/Users/yukikoga/src/github.com/gatchan0807/tokyo-ai-hackathon/server` をあなたのプロジェクトの実際のパスに置き換えてください
- `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`ANTHROPIC_API_KEY`を実際の値に置き換えてください

#### ステップ3: Claude Desktopの再起動

設定を保存してClaude Desktopを再起動します。

再起動後、MCPサーバーが接続されると、Claudeのメッセージ入力欄の下に「tools」セクションが表示され、以下のツールが利用可能になります：

- **log_activity** - 活動を記録
- **log_meal** - 食事を記録
- **get_efficiency** - 今日の燃費を計算

## トラブルシューティング

### MCPサーバーに接続できない場合

1. **コンソールを確認**: Claude Desktopの開発者ツールでエラーメッセージを確認
2. **環境変数を確認**: `.env`ファイルが正しく設定されているか確認
3. **ビルド**: `npm run build`を実行してから再度トライ
4. **ログを確認**: MCPサーバーをターミナルから起動して、エラーメッセージを確認

### Supabaseに接続できない場合

1. `SUPABASE_URL`と`SUPABASE_ANON_KEY`が正しいか確認
2. Supabaseプロジェクトのテーブルが正しく作成されているか確認
3. Supabaseの認証設定を確認

## 開発

### TypeScriptの型チェック
```bash
npm run build
```

### 本番用にコンパイル
```bash
npm run build
npm run start
```

## プロジェクト構造

```
server/
├── src/
│   └── index.ts          # メインのサーバー実装
├── dist/                 # コンパイル済みJavaScript
├── .env.example          # 環境変数の例
├── claude_desktop_config.json
├── tsconfig.json
└── package.json
```

## ライセンス

MIT
