/**
 * register-go.js — JSVisualizer のフロントエンドに Go の言語プロファイルを登録する
 *
 * app.js より先に評価されるよう、入口で最初に import する。
 * virtual:go-samples はビルド（scripts/build.mjs）が samples/go/*.go から作る。
 */
import { setLanguage } from 'js-visualizer/src/lang/index.js';
import { createGoProfile } from './lang/go.js';
import { SAMPLES, SAMPLE_GROUPS, DEFAULT_SAMPLE } from 'virtual:go-samples';

setLanguage(createGoProfile(SAMPLES, { groups: SAMPLE_GROUPS, defaultSample: DEFAULT_SAMPLE }));
