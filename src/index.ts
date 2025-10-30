// health-mcp-server/src/index.ts

import 'dotenv/config';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  TextContent
} from '@modelcontextprotocol/sdk/types.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// ===== 環境変数の取得と検証 =====
function validateEnvironment() {
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
  const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

  const errors: string[] = [];

  if (!SUPABASE_URL) {
    errors.push('SUPABASE_URL is not set');
  }
  if (!SUPABASE_ANON_KEY) {
    errors.push('SUPABASE_ANON_KEY is not set');
  }
  if (!ANTHROPIC_API_KEY) {
    errors.push('ANTHROPIC_API_KEY is not set');
  }

  if (errors.length > 0) {
    console.error('❌ 環境変数エラー:');
    errors.forEach(err => console.error(`  - ${err}`));
    console.error('\n📝 .env ファイルを作成してください:');
    console.error('  SUPABASE_URL=https://your-project.supabase.co');
    console.error('  SUPABASE_ANON_KEY=your_anon_key');
    console.error('  ANTHROPIC_API_KEY=your_api_key');
    process.exit(1);
  }

  return {
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    ANTHROPIC_API_KEY
  };
}

const env = validateEnvironment();

// ===== クライアントの初期化 =====
const supabase = createClient(env.SUPABASE_URL as string, env.SUPABASE_ANON_KEY as string);
const anthropic = new Anthropic({
  apiKey: env.ANTHROPIC_API_KEY
});

// ===== コアロジック (MCP & HTTP共通) =====

async function claudeAnalyze(input: string) {
  const message = await anthropic.messages.create({
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `以下の活動内容を解析して、JSON形式で返してください。
活動内容: "${input}"

返す形式:
{
  "activity": "活動名",
  "duration": 活動時間(分),
  "km": 獲得km数(数値)
}

例: "ジョギング30分" → {"activity": "ジョギング", "duration": 30, "km": 5}

JSONのみを返してください。`
      }
    ]
  });

  const content = message.content[0];
  if (content.type !== 'text') {
    throw new Error('Unexpected response type from Claude API');
  }

  const result = JSON.parse(content.text);
  return {
    activity: result.activity || 'その他',
    duration: result.duration || 0,
    km: result.km || 0
  };
}

async function logActivityCore(input: string) {
  // Claude APIで活動を解析
  const analyzed = await claudeAnalyze(input);
  
  // Supabaseに保存
  const { data, error } = await supabase
    .from('activities')
    .insert({
      date: new Date().toISOString().split('T')[0],
      activity_type: analyzed.activity,
      duration_minutes: analyzed.duration,
      km_earned: analyzed.km,
      created_at: new Date().toISOString()
    })
    .select()
    .single();
  
  if (error) throw error;
  
  return { 
    success: true, 
    data: analyzed,
    message: `${analyzed.activity} (${analyzed.duration}分) を記録しました！`
  };
}

async function logMealCore(calories: number) {
  const { data, error } = await supabase
    .from('meals')
    .insert({
      date: new Date().toISOString().split('T')[0],
      calories,
      created_at: new Date().toISOString()
    })
    .select()
    .single();
  
  if (error) throw error;
  
  return {
    success: true,
    data,
    message: `${calories}kcal を記録しました！`
  };
}

async function calculateEfficiencyCore() {
  const today = new Date().toISOString().split('T')[0];
  
  // 今日の活動を取得
  const { data: activities } = await supabase
    .from('activities')
    .select('*')
    .eq('date', today);
  
  // 今日の食事を取得
  const { data: meals } = await supabase
    .from('meals')
    .select('*')
    .eq('date', today);
  
  // 燃費計算
  const totalCalories = meals?.reduce((sum, m) => sum + m.calories, 0) || 0;
  const totalKm = activities?.reduce((sum, a) => sum + a.km_earned, 0) || 0;
  
  const fuelLiters = totalCalories / 200; // 200kcal = 1L
  const deadMiles = -5; // デッドマイル
  const netKm = totalKm + deadMiles;
  const efficiency = fuelLiters > 0 ? netKm / fuelLiters : 0;
  
  // ランク判定
  let rank = '';
  let emoji = '';
  if (efficiency >= 20) {
    rank = 'アスリート級';
    emoji = '🏆';
  } else if (efficiency >= 15) {
    rank = '超優秀';
    emoji = '🔥';
  } else if (efficiency >= 10) {
    rank = '優秀';
    emoji = '✨';
  } else if (efficiency >= 7) {
    rank = '良好';
    emoji = '👍';
  } else if (efficiency >= 5) {
    rank = '普通';
    emoji = '😅';
  } else {
    rank = '要改善';
    emoji = '💀';
  }
  
  return {
    efficiency: Math.round(efficiency * 10) / 10,
    rank,
    emoji,
    totalKm,
    netKm,
    fuelLiters: Math.round(fuelLiters * 10) / 10,
    activities: activities || [],
    meals: meals || []
  };
}

// ===== MCP Server (標準仕様) =====

const mcpServer = new Server({
  name: 'health-calculator',
  version: '1.0.0'
});

// ツール機能を登録
mcpServer.registerCapabilities({
  tools: {}
});

// ツール定義
mcpServer.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'log_activity',
        description: '活動を記録する（例: "今日ジョギング30分やった"）',
        inputSchema: {
          type: 'object' as const,
          properties: {
            input: {
              type: 'string',
              description: '活動内容の自然言語入力'
            }
          },
          required: ['input']
        }
      },
      {
        name: 'log_meal',
        description: '食事を記録する',
        inputSchema: {
          type: 'object' as const,
          properties: {
            calories: {
              type: 'number',
              description: '摂取カロリー（kcal）'
            }
          },
          required: ['calories']
        }
      },
      {
        name: 'get_efficiency',
        description: '今日の燃費を計算する',
        inputSchema: {
          type: 'object' as const,
          properties: {}
        }
      }
    ]
  };
});

// ツール実行
mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: unknown;

    if (name === 'log_activity') {
      const typedArgs = args as { input: string };
      result = await logActivityCore(typedArgs.input);
    } else if (name === 'log_meal') {
      const typedArgs = args as { calories: number };
      result = await logMealCore(typedArgs.calories);
    } else if (name === 'get_efficiency') {
      result = await calculateEfficiencyCore();
    } else {
      return {
        content: [
          {
            type: 'text',
            text: `Unknown tool: ${name}`
          }
        ]
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${errorMessage}`
        }
      ],
      isError: true
    };
  }
});

// ===== HTTP API (Raycast用) =====

const app = new Hono();

// CORS設定 (ローカル開発用)
app.use('/*', cors());

// ヘルスチェック
app.get('/', (c) => {
  return c.json({ 
    service: 'Health Calculator MCP Server',
    version: '1.0.0',
    status: 'running'
  });
});

// エラーメッセージ取得のヘルパー関数
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return '予期しないエラーが発生しました';
}

// 活動記録
app.post('/api/activity', async (c) => {
  try {
    const { input } = await c.req.json() as { input: string };
    const result = await logActivityCore(input);
    return c.json(result);
  } catch (error) {
    return c.json({
      success: false,
      error: getErrorMessage(error)
    }, 500);
  }
});

// 食事記録
app.post('/api/meal', async (c) => {
  try {
    const { calories } = await c.req.json() as { calories: number };
    const result = await logMealCore(calories);
    return c.json(result);
  } catch (error) {
    return c.json({
      success: false,
      error: getErrorMessage(error)
    }, 500);
  }
});

// 燃費取得
app.get('/api/efficiency', async (c) => {
  try {
    const result = await calculateEfficiencyCore();
    return c.json(result);
  } catch (error) {
    return c.json({
      success: false,
      error: getErrorMessage(error)
    }, 500);
  }
});

// 今日のデータ全取得
app.get('/api/today', async (c) => {
  try {
    const today = new Date().toISOString().split('T')[0];

    const [activitiesRes, mealsRes] = await Promise.all([
      supabase.from('activities').select('*').eq('date', today),
      supabase.from('meals').select('*').eq('date', today)
    ]);

    return c.json({
      activities: activitiesRes.data || [],
      meals: mealsRes.data || []
    });
  } catch (error) {
    return c.json({
      success: false,
      error: getErrorMessage(error)
    }, 500);
  }
});

// ===== サーバー起動 =====

const mode = process.argv[2];

async function main() {
  if (mode === '--mcp') {
    // MCP Serverモード (Claude Desktop用)
    console.log('🚀 Starting MCP Server (stdio mode)');
    const transport = new StdioServerTransport();
    await mcpServer.connect(transport);
  } else {
    // HTTP Serverモード (デフォルト)
    const port = parseInt(process.env.PORT || '3000', 10);
    console.log(`🚀 Starting HTTP Server on http://localhost:${port}`);
    serve({
      fetch: app.fetch,
      port
    });
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});