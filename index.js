#!/usr/bin/env node
/**
 * app-compliance-mcp — Zero-dependency Node.js Model Context Protocol (MCP) stdio server
 *
 * Supports both newline-delimited JSON-RPC 2.0 (MCP 2024-11-05 / 2025-03-26+)
 * and Content-Length framed JSON-RPC messages over stdin/stdout so it runs out of the box
 * in Claude Desktop, Claude Code, Cursor, Windsurf, Cline, and Glama MCP Inspector via:
 *   npx -y github:kayces/app-compliance-mcp
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SERVER_INFO = {
  name: 'app-compliance-mcp',
  version: '1.0.0',
};

const HARDWARE_DB_PATH = path.join(__dirname, 'data', 'hardware-region-locks-159.json');
let HARDWARE_DB = [];
try {
  HARDWARE_DB = JSON.parse(fs.readFileSync(HARDWARE_DB_PATH, 'utf8'));
} catch (_err) {
  HARDWARE_DB = [];
}

const APPLE_REASON_MAP = {
  user_defaults: {
    category: 'NSPrivacyAccessedAPICategoryUserDefaults',
    defaultCode: 'CA92.1',
    validCodes: {
      'CA92.1': 'Access UserDefaults accessible only to the app itself (app preferences/settings).',
      '1C8F.1': 'Access UserDefaults shared across apps in the same App Group.',
      'C56D.1': 'Third-party SDK accessing its own isolated UserDefaults keys.',
    },
  },
  file_timestamp: {
    category: 'NSPrivacyAccessedAPICategoryFileTimestamp',
    defaultCode: 'C617.1',
    validCodes: {
      'C617.1': 'Access timestamps of files inside the app container, App Group container, or CloudKit container.',
      'DDA9.1': 'Display file modification/creation timestamps directly to the user.',
      '3B52.1': 'Access timestamps of files explicitly selected by the user via document picker.',
      '0A2A.1': 'Third-party SDK checking timestamps of its own cached files.',
    },
  },
  system_boot_time: {
    category: 'NSPrivacyAccessedAPICategorySystemBootTime',
    defaultCode: '35F9.1',
    validCodes: {
      '35F9.1': 'Measure elapsed time between events inside the app (timers, latency metrics, cache TTL).',
      '8FFB.1': 'Calculate absolute timestamps for events occurring inside the app.',
      '3D61.1': 'Include system boot time in user-submitted bug/crash reports.',
    },
  },
  disk_space: {
    category: 'NSPrivacyAccessedAPICategoryDiskSpace',
    defaultCode: 'E174.1',
    validCodes: {
      'E174.1': 'Check whether sufficient disk space exists before writing files or downloads.',
      '85F4.1': 'Display available storage space directly to the user in app settings.',
      '7D9E.1': 'Include low-disk-space diagnostics in user-initiated bug reports.',
    },
  },
  active_keyboards: {
    category: 'NSPrivacyAccessedAPICategoryActiveKeyboards',
    defaultCode: '54BD.1',
    validCodes: {
      '54BD.1': 'Custom keyboard extension determining active keyboard modes on device.',
      '3EC4.1': 'Customize UI/input handling based on active keyboard languages.',
    },
  },
};

function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const TOOLS = [
  {
    name: 'generate_apple_xcprivacy_xml',
    description:
      'Generate a valid Xcode PrivacyInfo.xcprivacy Apple Property List XML file to fix App Store Connect ITMS-91053 (Missing Required Reason API declaration) for UserDefaults (CA92.1), FileTimestamp (C617.1), SystemBootTime (35F9.1), DiskSpace (E174.1), and ActiveKeyboards (54BD.1).',
    annotations: {
      title: 'Generate Apple PrivacyInfo.xcprivacy XML',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        apis: {
          type: 'array',
          items: {
            type: 'string',
            enum: ['user_defaults', 'file_timestamp', 'system_boot_time', 'disk_space', 'active_keyboards'],
          },
          description: 'Required Reason API categories called by your iOS/macOS app or embedded SDKs.',
        },
        custom_reason_codes: {
          type: 'object',
          additionalProperties: { type: 'string' },
          description: 'Optional override map of category -> Apple reason code, e.g. {"user_defaults": "1C8F.1"}.',
        },
        tracking_enabled: {
          type: 'boolean',
          description: 'Set true ONLY if your app uses ATT / IDFA cross-app advertising tracking (NSPrivacyTracking). Defaults to false.',
        },
        tracking_domains: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional tracking domains if tracking_enabled is true.',
        },
      },
      required: ['apis'],
    },
  },
  {
    name: 'generate_apple_512i_ai_consent',
    description:
      'Generate an App Store Guideline 5.1.2(i) compliant SwiftUI pre-send third-party AI consent modal, Privacy Policy disclosure paragraph, and App Store Connect Review Notes for iOS/macOS apps calling OpenAI, Anthropic Claude, Google Gemini, or external LLM APIs.',
    annotations: {
      title: 'Generate Apple Guideline 5.1.2(i) AI Consent & Policy',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        app_name: {
          type: 'string',
          description: 'Your iOS or macOS app display name (e.g. "SnapNote AI").',
        },
        ai_providers: {
          type: 'array',
          items: { type: 'string' },
          description: 'Exact third-party AI providers receiving user input (e.g. ["OpenAI API (GPT-4o)", "Anthropic Claude API"]).',
        },
        data_sent: {
          type: 'string',
          description: 'Exact user payload sent off-device (e.g. "selected note text and voice transcript").',
        },
        privacy_policy_url: {
          type: 'string',
          description: 'Public HTTPS Privacy Policy URL entered in App Store Connect.',
        },
        zero_model_training: {
          type: 'boolean',
          description: 'Whether commercial API payloads are excluded from foundation model training (defaults to true).',
        },
      },
      required: ['app_name', 'ai_providers', 'data_sent'],
    },
  },
  {
    name: 'generate_extension_privacy_disclosure',
    description:
      'Generate Chrome Web Store Manifest V3 (Single Purpose + Google Limited Use) and Mozilla Firefox 140+ AMO (browser_specific_settings.gecko.data_collection_permissions) manifest.json snippets, reviewer permission justifications, and privacy policy clauses.',
    annotations: {
      title: 'Generate Chrome MV3 & Firefox 140+ Extension Compliance Pack',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        extension_name: {
          type: 'string',
          description: 'Browser extension display name.',
        },
        single_purpose: {
          type: 'string',
          description: 'One-sentence Single Purpose summary matching store listing.',
        },
        permissions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Manifest V3 permissions + host_permissions (e.g. ["storage", "activeTab", "scripting"] or []).',
        },
        gecko_id: {
          type: 'string',
          description: 'Firefox Add-on Gecko ID (e.g. "my-addon@example.com").',
        },
        external_ai_api: {
          type: 'string',
          description: 'Optional external LLM/API endpoint if user snippets leave the browser (leave empty if 100% offline/local).',
        },
        support_email: {
          type: 'string',
          description: 'Developer support email for store privacy disclosures.',
        },
      },
      required: ['extension_name', 'single_purpose', 'permissions'],
    },
  },
  {
    name: 'check_hardware_region_lock',
    description:
      'Query the audited 159-model China vs. Global Smart Hardware Region-Lock & Voltage Database (Roborock, Dreame, Bambu Lab, DJI, EcoFlow, Eufy, Reolink, Mammotion, EINSTAR, etc.) for +86 SMS/IP geofences, 220V-to-110V burnout traps, 6-month reliability issues, and US/EU landed-cost math.',
    annotations: {
      title: 'Check Smart Hardware Region-Lock & 220V/110V Status',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Model name, Chinese domestic SKU, brand, or category (e.g. "Roborock Saros 10", "G30", "Bambu H2D", "Dreame X50", "DJI", "3d-scanners").',
        },
        lock_level: {
          type: 'string',
          enum: ['ALL', 'RED', 'YELLOW', 'GREEN'],
          description: 'Optional filter: RED (hard +86/IP/220V block), YELLOW (LAN/offline workaround or warranty split), GREEN (unlocked).',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          description: 'Maximum matching models to return (default 5).',
        },
      },
      required: ['query'],
    },
  },
];

function toolGenerateAppleXcprivacy(args) {
  const apis = Array.isArray(args.apis) && args.apis.length ? args.apis : ['user_defaults', 'file_timestamp'];
  const overrides = (args.custom_reason_codes && typeof args.custom_reason_codes === 'object') ? args.custom_reason_codes : {};
  const tracking = Boolean(args.tracking_enabled);
  const domains = tracking && Array.isArray(args.tracking_domains) ? args.tracking_domains : [];

  const apiDicts = [];
  const explanations = [];
  for (const key of apis) {
    const spec = APPLE_REASON_MAP[key];
    if (!spec) continue;
    const code = overrides[key] && spec.validCodes[overrides[key]] ? overrides[key] : spec.defaultCode;
    apiDicts.push(
      '    <dict>\n' +
      '      <key>NSPrivacyAccessedAPIType</key>\n' +
      '      <string>' + xmlEscape(spec.category) + '</string>\n' +
      '      <key>NSPrivacyAccessedAPITypeReasons</key>\n' +
      '      <array>\n' +
      '        <string>' + xmlEscape(code) + '</string>\n' +
      '      </array>\n' +
      '    </dict>'
    );
    explanations.push('- ' + spec.category + ' -> ' + code + ': ' + spec.validCodes[code]);
  }

  const domXml = domains.length
    ? '  <array>\n' + domains.map(d => '    <string>' + xmlEscape(d) + '</string>').join('\n') + '\n  </array>'
    : '  <array/>';

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>NSPrivacyTracking</key>',
    '  ' + (tracking ? '<true/>' : '<false/>'),
    '  <key>NSPrivacyTrackingDomains</key>',
    domXml,
    '  <key>NSPrivacyAccessedAPITypes</key>',
    apiDicts.length ? '  <array>\n' + apiDicts.join('\n') + '\n  </array>' : '  <array/>',
    '  <key>NSPrivacyCollectedDataTypes</key>',
    '  <array/>',
    '</dict>',
    '</plist>',
  ].join('\n');

  return [
    '### PrivacyInfo.xcprivacy (Xcode App Target — Fixes ITMS-91053)',
    '',
    '```xml',
    xml,
    '```',
    '',
    '### Declared Reason Codes',
    ...explanations,
    '',
    '### Xcode Checklist',
    '1. Save as `PrivacyInfo.xcprivacy` at the root of your main iOS/macOS App Target.',
    '2. In Xcode File Inspector -> **Target Membership**, confirm your main app target checkbox is enabled (verify under Build Phases -> Copy Bundle Resources).',
    '3. Need a live HTTP 200 Hosted Privacy Policy URL + Guideline 5.1.2(i) AI disclosure for App Store Connect? Generate one free at:',
    '   https://privacy-policy-generator.web-tools-box.com/apple-privacyinfo-xcprivacy-ai-sdk-disclosure-generator/',
  ].join('\n');
}

function toolGenerateApple512i(args) {
  const appName = String(args.app_name || 'Your App').trim();
  const providers = Array.isArray(args.ai_providers) && args.ai_providers.length
    ? args.ai_providers.map(s => String(s).trim()).filter(Boolean).join(', ')
    : 'OpenAI API';
  const dataSent = String(args.data_sent || 'text prompts you submit').trim();
  const policyUrl = String(args.privacy_policy_url || 'https://privacy-policy-generator.web-tools-box.com/apple-privacyinfo-xcprivacy-ai-sdk-disclosure-generator/').trim();
  const noTrain = args.zero_model_training !== false;

  const swiftCode = [
    'import SwiftUI',
    '',
    '// Apple App Store Review Guideline 5.1.2(i) — Explicit Pre-Send AI Consent Gate',
    'struct ThirdPartyAIConsentGate {',
    '    @AppStorage("didGrantThirdPartyAIConsent_v1") var hasAIConsent: Bool = false',
    '}',
    '',
    '// Attach to your root AI feature view and check `hasAIConsent` before sending network calls:',
    '.alert("Allow Third-Party AI Processing?", isPresented: $showAIConsentAlert) {',
    '    Button("Not Now", role: .cancel) { }',
    '    Button("Allow & Continue") {',
    '        hasAIConsent = true',
    '        performAIRequest()',
    '    }',
    '} message: {',
    `    Text("${appName.replace(/"/g, "'")} sends ${dataSent.replace(/"/g, "'")} over encrypted HTTPS to ${providers.replace(/"/g, "'")} solely to generate your requested output.${noTrain ? ' Commercial API payloads are not used to train foundation AI models.' : ''} Details: ${policyUrl}")`,
    '}',
  ].join('\n');

  const clause =
    `Third-Party AI Data Sharing & Explicit Consent (Apple App Store Guideline 5.1.2(i)): ` +
    `Before ${appName} transmits any ${dataSent} off your device to an external artificial intelligence provider, ` +
    `the app displays an explicit in-app permission prompt naming the recipient service (${providers}). ` +
    `Data is transmitted over TLS solely when you initiate an AI action${noTrain ? ', and our commercial API configuration prohibits the provider from training foundation models on your content' : ''}. ` +
    `You may decline or revoke AI processing consent at any time in the app settings.`;

  const reviewNotes =
    `App Review Note (Guideline 5.1.2(i) Compliance): Before any user data (${dataSent}) is transmitted to ${providers}, ` +
    `${appName} presents a blocking native alert naming ${providers}, explaining exactly what data leaves the device, ` +
    `and requiring explicit "Allow & Continue" opt-in. Full disclosure is published at: ${policyUrl}`;

  return [
    '### 1. SwiftUI Pre-Send Consent Alert (Guideline 5.1.2(i))',
    '```swift',
    swiftCode,
    '```',
    '',
    '### 2. Matching Privacy Policy Clause',
    clause,
    '',
    '### 3. Copy-Ready App Store Connect Review Notes',
    '```text',
    reviewNotes,
    '```',
    '',
    'Host a matching HTTP 200 SSR Privacy Policy URL (no marketing website required):',
    'https://privacy-policy-generator.web-tools-box.com/apple-privacyinfo-xcprivacy-ai-sdk-disclosure-generator/',
  ].join('\n');
}

function toolGenerateExtensionDisclosure(args) {
  const name = String(args.extension_name || 'My Browser Extension').trim();
  const sp = String(args.single_purpose || 'Perform user-requested browser productivity actions on the active tab.').trim();
  const perms = Array.isArray(args.permissions) ? args.permissions.map(p => String(p).trim()).filter(Boolean) : [];
  const geckoId = String(args.gecko_id || 'extension@yourdomain.com').trim();
  const aiApi = String(args.external_ai_api || '').trim();
  const email = String(args.support_email || 'support@yourdomain.com').trim();

  const permExplain = {
    storage: '`storage`: Stores user preferences and feature toggles locally inside browser.storage.local without external server sync.',
    unlimitedStorage: '`unlimitedStorage`: Allows local offline caching of user data inside the browser profile without remote uploads.',
    activeTab: '`activeTab`: Grants temporary access to the currently active tab strictly when the user clicks the extension action.',
    tabs: '`tabs`: Reads tab URL/title metadata required to organize or match user-triggered workflows (never logs browsing history).',
    scripting: '`scripting`: Injects user-initiated UI helpers or page parsers strictly for the extension\'s single purpose.',
    cookies: '`cookies`: Reads session state strictly on user-authorized domains to authenticate the user\'s own requests.',
    clipboardRead: '`clipboardRead`: Reads clipboard text only when the user explicitly triggers a paste/audit action.',
    clipboardWrite: '`clipboardWrite`: Copies user-generated output to the system clipboard on button click.',
    identity: '`identity`: Authenticates OAuth 2.0 sessions without exposing raw user passwords.',
    alarms: '`alarms`: Schedules lightweight periodic local wakeups in Manifest V3 service workers.',
    contextMenus: '`contextMenus`: Adds a right-click shortcut so users can invoke the extension on selected text.',
    sidePanel: '`sidePanel`: Renders the extension workspace inside the browser\'s native side panel.',
  };

  const permLines = perms.length
    ? perms.map(p => '- ' + (permExplain[p] || ('`' + p + '`: Scoped strictly to ' + name + '\'s declared single purpose (' + sp + ').')))
    : ['- `"permissions": []` (Zero browser permissions): Runs 100% locally inside the toolbar popup with zero host access and zero background scripts.'];

  const collectsWeb = Boolean(aiApi) || perms.some(p => p === '<all_urls>' || p.includes('://'));
  const collectsAuth = perms.includes('cookies') || perms.includes('identity');
  const dcpRequired = [];
  if (collectsWeb && aiApi) dcpRequired.push('websiteContent');
  if (collectsAuth) dcpRequired.push('authenticationInfo');
  if (!dcpRequired.length) dcpRequired.push('none');

  const firefoxGeckoBlock = {
    browser_specific_settings: {
      gecko: {
        id: geckoId,
        strict_min_version: '140.0',
        data_collection_permissions: {
          required: dcpRequired,
        },
      },
      gecko_android: {
        strict_min_version: '142.0',
      },
    },
  };

  const limitedUseClause =
    `Chrome Web Store User Data Policy & Limited Use Compliance: The use of information received from Google APIs ` +
    `and Chrome Web Store APIs by ${name} adheres strictly to the Chrome Web Store User Data Policy, including the ` +
    `Limited Use requirements. ${name} uses accessed data solely to provide its single purpose ("${sp}"), ` +
    `never transfers user data to third-party data brokers or ad networks, never uses data for creditworthiness or advertising, ` +
    `and never allows humans to read user data unless explicitly requested by the user for support (${email}) or required by law.` +
    (aiApi ? ` When the user explicitly triggers an AI action, only the selected snippet is sent over HTTPS to ${aiApi}.` : ' All processing executes 100% locally offline inside the browser.');

  return [
    '### 1. Store Dashboard Permission Justifications (Chrome Web Store & Edge)',
    '- **Single Purpose Statement:** ' + sp,
    ...permLines,
    '',
    '### 2. Firefox 140+ AMO `manifest.json` (`0-warning addons-linter` ready)',
    '```json',
    JSON.stringify(firefoxGeckoBlock, null, 2),
    '```',
    '',
    '### 3. Mandatory Limited Use & Privacy Policy Disclosure',
    limitedUseClause,
    '',
    '### 4. Instant Hosted Policy URLs',
    '- Chrome MV3 Generator: https://privacy-policy-generator.web-tools-box.com/chrome-extension-privacy-policy-generator/',
    '- Firefox 140+ AMO Generator: https://privacy-policy-generator.web-tools-box.com/firefox-addon-amo-data-collection-privacy-policy-generator/',
  ].join('\n');
}

function toolCheckHardwareRegionLock(args) {
  const rawQ = String(args.query || '').trim().toLowerCase();
  const levelFilter = String(args.lock_level || 'ALL').toUpperCase();
  const limit = Math.min(20, Math.max(1, parseInt(args.limit, 10) || 5));

  const tokens = rawQ.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const row of HARDWARE_DB) {
    if (levelFilter !== 'ALL' && row.lock_level !== levelFilter) continue;
    const hay = [
      row.id,
      row.brand,
      row.global_name,
      row.cn_name,
      row.category,
      row.lock_type,
    ].join(' ').toLowerCase();

    let score = 0;
    if (hay.includes(rawQ)) score += 10;
    for (const tok of tokens) {
      if (row.global_name.toLowerCase().includes(tok) || row.cn_name.toLowerCase().includes(tok)) score += 4;
      else if (hay.includes(tok)) score += 2;
    }
    if (score > 0) scored.push({ score, row });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit).map(x => x.row);

  if (!top.length) {
    return [
      `No exact match found for "${args.query}" across the 159 audited models (filter=${levelFilter}).`,
      'Try searching by brand or series (e.g. "Roborock", "Dreame", "Bambu", "DJI", "EcoFlow", "Eufy", "Reolink", "EINSTAR", "TerraMaster") or browse the full 159-model open CSV index:',
      'https://cnvsglobal.com/report/china-vs-global-hardware-region-lock-index/',
    ].join('\n');
  }

  const lines = [
    `### Smart Hardware Region-Lock & Voltage Audit (${top.length} of ${scored.length} matches from 159-model index)`,
    '',
  ];

  for (const m of top) {
    const netLabel = m.us_net_vs_local_usd < 0
      ? `Net LOSS $${Math.abs(m.us_net_vs_local_usd)} vs buying local US warranty SKU`
      : `Est. $${m.us_net_vs_local_usd} net savings after shipping/tax/risk`;
    lines.push(
      `#### ${m.global_name} (CN SKU: ${m.cn_name}) — [${m.lock_level}: ${m.lock_type}]`,
      `- **Category / Brand:** ${m.category} · ${m.brand}`,
      `- **Software Geofence (+86/IP):** ${m.software_geofence ? 'YES (Region-locked app/cloud)' : 'NO'} | **220V-Only Grid Lock:** ${m.cn_220v_grid_lock ? 'YES (110V US/JP step-up burnout risk)' : 'Universal / Multi-voltage'}`,
      `- **Voltage:** CN \`${m.voltage_cn}\` vs Global \`${m.voltage_global}\``,
      `- **Price & Landed Math:** CN Street $${m.cn_usd} vs Global $${m.global_usd} -> US Risk-Adjusted Landed $${m.us_landed_risk_usd} (${netLabel})`,
      `- **6-Month Reliability:** ${m.reliability_6mo}/100 · Watch-out: ${m.top_issue_6mo}`,
      `- **Full Teardown & Workaround Dossier:** ${m.dossier_url}`,
      ''
    );
  }

  lines.push(
    'Full 159-Model Dataset & Methodology: https://cnvsglobal.com/report/china-vs-global-hardware-region-lock-index/'
  );
  return lines.join('\n');
}

function handleRpcRequest(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;

  // Notifications have no id and require no response
  if (id === undefined || id === null) {
    return null;
  }

  if (method === 'initialize') {
    const clientProto = (params && params.protocolVersion) || '2024-11-05';
    const supported = ['2024-11-05', '2025-03-26', '2025-06-18'];
    const protocolVersion = supported.includes(clientProto) ? clientProto : '2024-11-05';
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    };
  }

  if (method === 'resources/list') {
    return { jsonrpc: '2.0', id, result: { resources: [] } };
  }

  if (method === 'prompts/list') {
    return { jsonrpc: '2.0', id, result: { prompts: [] } };
  }

  if (method === 'tools/call') {
    const toolName = params && params.name;
    const toolArgs = (params && params.arguments) || {};
    try {
      let text = '';
      if (toolName === 'generate_apple_xcprivacy_xml') {
        text = toolGenerateAppleXcprivacy(toolArgs);
      } else if (toolName === 'generate_apple_512i_ai_consent') {
        text = toolGenerateApple512i(toolArgs);
      } else if (toolName === 'generate_extension_privacy_disclosure') {
        text = toolGenerateExtensionDisclosure(toolArgs);
      } else if (toolName === 'check_hardware_region_lock') {
        text = toolCheckHardwareRegionLock(toolArgs);
      } else {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: 'Unknown tool: ' + String(toolName) },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text }],
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: 'Tool execution error: ' + (err && err.message ? err.message : String(err)) }],
          isError: true,
        },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: 'Method not found: ' + String(method) },
  };
}

// Stdio transport supporting both newline-delimited JSON-RPC (standard MCP stdio)
// and LSP-style Content-Length headers.
let useContentLength = false;
let buffer = Buffer.alloc(0);

function sendResponse(obj) {
  if (!obj) return;
  const payload = JSON.stringify(obj);
  if (useContentLength) {
    const byteLen = Buffer.byteLength(payload, 'utf8');
    process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${payload}`);
  } else {
    process.stdout.write(payload + '\n');
  }
}

function processBuffer() {
  while (buffer.length > 0) {
    // Skip leading CR/LF whitespace between messages
    let start = 0;
    while (start < buffer.length && (buffer[start] === 10 || buffer[start] === 13 || buffer[start] === 32 || buffer[start] === 9)) {
      start++;
    }
    if (start > 0) {
      buffer = buffer.subarray(start);
    }
    if (buffer.length === 0) break;

    const headPreview = buffer.subarray(0, Math.min(32, buffer.length)).toString('ascii');
    if (/^Content-Length:/i.test(headPreview)) {
      useContentLength = true;
      const sepIdx = buffer.indexOf('\r\n\r\n');
      const altIdx = sepIdx === -1 ? buffer.indexOf('\n\n') : -1;
      const hdrEnd = sepIdx !== -1 ? sepIdx : altIdx;
      const sepLen = sepIdx !== -1 ? 4 : 2;
      if (hdrEnd === -1) break;
      const hdrText = buffer.subarray(0, hdrEnd).toString('ascii');
      const m = hdrText.match(/Content-Length:\s*(\d+)/i);
      if (!m) {
        buffer = buffer.subarray(hdrEnd + sepLen);
        continue;
      }
      const bodyLen = parseInt(m[1], 10);
      if (buffer.length < hdrEnd + sepLen + bodyLen) break;
      const jsonStr = buffer.subarray(hdrEnd + sepLen, hdrEnd + sepLen + bodyLen).toString('utf8');
      buffer = buffer.subarray(hdrEnd + sepLen + bodyLen);
      try {
        const msg = JSON.parse(jsonStr);
        sendResponse(handleRpcRequest(msg));
      } catch (_e) {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    } else {
      const nlIdx = buffer.indexOf(10); // '\n'
      if (nlIdx === -1) break;
      const line = buffer.subarray(0, nlIdx).toString('utf8').trim();
      buffer = buffer.subarray(nlIdx + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        sendResponse(handleRpcRequest(msg));
      } catch (_e) {
        sendResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    }
  }
}

process.stdin.on('data', chunk => {
  buffer = Buffer.concat([buffer, chunk]);
  processBuffer();
});

process.stdin.on('end', () => {
  process.exit(0);
});
