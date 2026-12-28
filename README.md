# app-compliance-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-kayces-app-compliance-mcp-32faac4c/badge.svg)](https://www.tensorblock.co/mcp/servers/github-kayces-app-compliance-mcp-32faac4c)

[![app-compliance-mcp MCP server](https://glama.ai/mcp/servers/kayces/app-compliance-mcp/badges/score.svg)](https://glama.ai/mcp/servers/kayces/app-compliance-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f766e.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-1d4ed8.svg)](package.json)

A zero-dependency local **Model Context Protocol (MCP)** `stdio` server for shipping iOS/macOS apps, Chrome/Firefox browser extensions, and cross-border smart hardware builds without getting stuck in store review rejections or region-lock bricks.

Runs offline on standard Node.js (`>= 18`) with **zero external npm packages**, zero API keys, and zero network egress.

---

## Quick Start (`npx` — Claude Desktop, Cursor, Windsurf, Claude Code)

Add this block to your `claude_desktop_config.json`, `.cursor/mcp.json`, or Windsurf MCP settings:

```json
{
  "mcpServers": {
    "app-compliance": {
      "command": "npx",
      "args": ["-y", "github:kayces/app-compliance-mcp"]
    }
  }
}
```

Or add directly in Claude Code CLI:

```bash
claude mcp add app-compliance -- npx -y github:kayces/app-compliance-mcp
```

---

## Tools Included (4 Read-Only Deterministic Tools)

### 1. `generate_apple_xcprivacy_xml`
Fixes App Store Connect **`ITMS-91053: Missing API declaration`** binary upload rejections by generating a valid Apple Property List `PrivacyInfo.xcprivacy` XML file for Required Reason APIs:
- `NSPrivacyAccessedAPICategoryUserDefaults` (`CA92.1`, `1C8F.1`, `C56D.1`)
- `NSPrivacyAccessedAPICategoryFileTimestamp` (`C617.1`, `DDA9.1`, `3B52.1`, `0A2A.1`)
- `NSPrivacyAccessedAPICategorySystemBootTime` (`35F9.1`, `8FFB.1`, `3D61.1`)
- `NSPrivacyAccessedAPICategoryDiskSpace` (`E174.1`, `85F4.1`, `7D9E.1`)
- `NSPrivacyAccessedAPICategoryActiveKeyboards` (`54BD.1`, `3EC4.1`)

### 2. `generate_apple_512i_ai_consent`
Fixes human App Review rejections under **Apple Guideline `5.1.2(i)`** when an iOS/macOS app sends user text, photos, or audio to external LLMs (OpenAI, Anthropic Claude, Google Gemini, DeepSeek). Outputs:
- Ready-to-drop **SwiftUI pre-send explicit consent `.alert` code** (`@AppStorage` gated) naming the exact AI provider(s);
- Matching **Privacy Policy disclosure clause**;
- Copy-ready **App Store Connect Review Notes** paragraph.

### 3. `generate_extension_privacy_disclosure`
Builds browser extension store review artifacts in one call:
- **Chrome Web Store Manifest V3**: Single Purpose statement, per-permission reviewer justifications (`storage`, `activeTab`, `tabs`, `scripting`, `cookies`, `identity`, `sidePanel`), and the mandatory **Google API Services / Chrome Web Store Limited Use** paragraph;
- **Mozilla Firefox 140+ AMO**: `0-warning addons-linter` ready `browser_specific_settings.gecko.data_collection_permissions` JSON block (`strict_min_version: "140.0"`, Android `"142.0"`).

### 4. `check_hardware_region_lock`
Queries our offline **159-model China vs. Global Smart Hardware Region-Lock & Voltage Index** across 13 categories (Roborock, Dreame, Bambu Lab, DJI, EcoFlow, Eufy, Reolink, Mammotion, SHINING 3D EINSTAR, TerraMaster, etc.):
- Flags hard `+86` SMS / cloud IP geofences (`RED`), LAN-only or warranty-split models (`YELLOW`), and unlocked hardware (`GREEN`);
- Exposes `220V`-only heated dock / inverter burnout traps on `110V/100V` North American & Japanese grids;
- Compares CN street price vs. US/EU landed tax + risk-adjusted cost and 6-month field reliability watch-outs.

---

## Companion Hosted Web Tools (Visual Builders & Open CSV)

If you also need a public, non-JS **HTTP 200 Server-Side Rendered (SSR) Privacy Policy URL** to paste directly into App Store Connect, Google Play Console, Chrome Web Store, OpenAI Custom GPT Actions, or Shopify Partner Dashboard:

- **Developer Store-Approval Privacy Policy Generator (Free SSR Hosted URLs)**: [https://privacy-policy-generator.web-tools-box.com/](https://privacy-policy-generator.web-tools-box.com/)
- **Visual Apple `ITMS-91053` `PrivacyInfo.xcprivacy` + Guideline `5.1.2(i)` Builder**: [https://privacy-policy-generator.web-tools-box.com/apple-privacyinfo-xcprivacy-ai-sdk-disclosure-generator/](https://privacy-policy-generator.web-tools-box.com/apple-privacyinfo-xcprivacy-ai-sdk-disclosure-generator/)
- **Chrome Extension MV3 & Firefox 140+ AMO Policy Generators**: [Chrome MV3](https://privacy-policy-generator.web-tools-box.com/chrome-extension-privacy-policy-generator/) · [Firefox 140+ AMO](https://privacy-policy-generator.web-tools-box.com/firefox-addon-amo-data-collection-privacy-policy-generator/)
- **The 2026 Smart Hardware Region-Lock Index (159-Model Teardown & Open CSV)**: [https://cnvsglobal.com/report/china-vs-global-hardware-region-lock-index/](https://cnvsglobal.com/report/china-vs-global-hardware-region-lock-index/)

---

## Try Online on Glama MCP Directory & Inspector

You can inspect `app-compliance-mcp` on the [Glama MCP Server Directory](https://glama.ai/mcp/servers/kayces/app-compliance-mcp) (browse all [MCP servers](https://glama.ai/mcp/servers)):
- Browse all 4 tool schemas and inspect the automated security & quality score;
- Test tool calls interactively in your browser using the [Glama MCP Inspector](https://glama.ai/mcp/inspector).

---

## License

MIT License — see [LICENSE](LICENSE). Templates and compliance checklists are engineering aids, not formal legal representation.
