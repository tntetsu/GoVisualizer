/**
 * app.js — GoVisualizer の入口
 *
 * JSVisualizer のフロントエンド（js-visualizer/src/app.js）を、Go の言語プロファイルで起動する。
 * ESM は import を順に評価するので、register-go.js（setLanguage）が app.js より先に動く。
 */
import './register-go.js';
import 'js-visualizer/src/app.js';
