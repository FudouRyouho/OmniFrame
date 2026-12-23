// [omniframe] Derivado de warframe-items/build/wikia/WikiaDataScraper.ts (commit 5056d7f30, MIT): los fallos se propagan (#121).
// [omniframe] Procedencia y licencia en omniframe-items/THIRD_PARTY_NOTICES.md.
// A lot of this is gonna use "any" or unknown assigments. Will probably play around with it and help redo it (Ornstein)
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import path from 'path';

import { load } from 'cheerio';
import fetch from 'node-fetch';
import { LuaFactory } from 'wasmoon';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { getLuaData } from '../../../build/wikia/luaData.mjs';

const blueprintUrl = 'https://wiki.warframe.com/w/Module:Blueprints/data?action=edit';

const convertLuaDataToJson = async (luaData: string, luaDataName: string): Promise<Record<string, unknown>> => {
  const wikiaPath = fileURLToPath(new URL('../wikia/', import.meta.url));
  const JSONlua = path.join(wikiaPath, 'JSON.lua');

  // Encode lua tables to json using http://regex.info/blog/lua/json
  const factory = new LuaFactory();
  const lua = await factory.createEngine();
  await factory.mountFile('JSON.lua', readFileSync(JSONlua));
  await lua.doString('JSON = assert(loadfile "JSON.lua")()');
  lua.global.set(luaDataName, luaData);
  await lua.doString(`${luaDataName} = assert(load(${luaDataName}))()`);

  const data = await lua.doString(`return JSON:encode(${luaDataName})`);

  try {
    return JSON.parse(data) as Record<string, unknown>;
  } catch (err) {
    console.error(`Failed encode lua to json:\n${String(err)}`);
    throw err;
  } finally {
    lua.global.close();
  }
};

const getImageUrls = async (things: Record<string, { Image?: string }>): Promise<Record<string, string>> => {
  const titles: string[] = [];
  Object.keys(things).forEach((thingName) => {
    const thing = things[thingName];
    if (thing?.Image) {
      titles.push(`File:${thing.Image}`);
    }
  });

  // Split titles into batches of 50, the max allowed by the wikimedia API
  const titleBatches: string[][] = [];
  while (titles.length > 0) {
    titleBatches.push(titles.splice(0, 50));
  }

  const urlRequests = titleBatches.map(async (titleBatch) => {
    const request = new fetch.Request(imageQueryUrl(titleBatch));
    const d = await fetch(request);
    if (!d.ok) {
      throw new Error(`Image URL fetch failed: ${String(d.status)} ${d.statusText}`);
    }
    return await d.json();
  });

  return readImageUrls(await Promise.all(urlRequests), titleBatches);
};

// Titles are encoded: a `&` in a file name would otherwise cut the list short without any error.
export const imageQueryUrl = (titles: string[]): string => {
  const params = { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url', format: 'json' };
  return `https://wiki.warframe.com/api.php?${String(new URLSearchParams(params))}`;
};

// A 200 answer can still be an error or a partial one; taking it would drop images without a word.
export const readImageUrls = (answers: any[], batches: string[][]): Record<string, string> => {
  const urls: Record<string, string> = {};
  answers.forEach((data: any, index: number) => {
    const incomplete = (): Error => new Error(`Image URL answer incomplete: ${JSON.stringify(data).slice(0, 200)}`);
    const pages = data?.query?.pages;
    if (data?.error || data?.continue || !pages) throw incomplete();
    const normalized = new Map((data.query.normalized ?? []).map((n: any) => [n.from, n.to]));
    const answered = new Set(Object.values(pages).map((page: any) => page?.title));
    const lost = batches[index]?.find((title) => !answered.has(normalized.get(title) ?? title));
    if (lost) throw new Error(`Image URL answer incomplete: no answer for ${lost}`);
    Object.keys(pages).forEach((id) => {
      if (parseInt(id, 10) > -1) {
        const page = pages[id];
        const title = page?.title?.replace('File:', '');
        const imageInfo = page?.imageinfo?.[0];
        if (!title || !imageInfo?.url) throw incomplete();
        urls[title] = imageInfo.url;
      }
    });
  });
  return urls;
};

const defaultTransform = async (): Promise<undefined> => Promise.resolve(undefined);

const nameCompare = <T extends { name: string }>(first: T, second: T): number => {
  if (first.name < second.name) {
    return -1;
  }
  if (first.name > second.name) {
    return 1;
  }
  return 0;
};

type TransformFunction<T> = (
  data: Record<string, unknown>,
  imageUrls: Record<string, string>,
  blueprints: Record<string, unknown>
) => T | undefined | Promise<T | undefined>;

let blueprintsPromise: Promise<Record<string, unknown>> | undefined;

// Loaded on first use and shared by every scraper; a failure is not cached.
const loadBlueprints = (): Promise<Record<string, unknown>> =>
  (blueprintsPromise ??= (async () => {
    const data = await convertLuaDataToJson(await getLuaData(blueprintUrl), 'BlueprintsData');
    const typedData = data as { Blueprints?: Record<string, unknown>; Suits?: Record<string, unknown> };
    const { Blueprints = {}, Suits = {} } = typedData;
    return { ...Blueprints, ...Suits };
  })().catch((err: unknown) => {
    blueprintsPromise = undefined;
    throw err;
  }));

/**
 * Scrape Wikia data from data modules
 */
export default class WikiaDataScraper<T extends { name: string }> {
  private readonly url?: string;
  private urls?: string[];
  private readonly luaObjectName: string;
  private readonly transformFunction: TransformFunction<T>;

  constructor(url: string | string[], luaObjectName: string, transformFunction?: TransformFunction<T>) {
    if (Array.isArray(url)) {
      this.urls = url;
    } else {
      this.url = url;
    }
    this.luaObjectName = luaObjectName;
    this.transformFunction = transformFunction ?? (defaultTransform);
  }

  async scrape(): Promise<T[]> {
    const jsonData: Record<string, Record<string, unknown>> = {};
    jsonData[`${this.luaObjectName}s`] = {};
    if (this.url) {
      const luaData = await getLuaData(this.url);
      const jTemp = await convertLuaDataToJson(luaData, this.luaObjectName);
      Object.keys(jTemp).forEach((key) => {
        const item = jTemp[key] as Record<string, unknown>;
        if (!item.name) {
          jsonData[`${this.luaObjectName}s`] = {
            ...jsonData[`${this.luaObjectName}s`],
            ...jTemp,
          };
        }
      });
    } else if (this.urls?.length) {
      const tables = await Promise.all(
        this.urls.map(async (url) => convertLuaDataToJson(await getLuaData(url), this.luaObjectName))
      );
      tables.forEach((jTemp) => {
        jsonData[`${this.luaObjectName}s`] = {
          ...jsonData[`${this.luaObjectName}s`],
          ...jTemp,
        };
      });
    }
    const luaObjectsData = jsonData[`${this.luaObjectName}s`];
    if (luaObjectsData?.[`${this.luaObjectName}s`]) {
      const nestedData = luaObjectsData[`${this.luaObjectName}s`];
      if (nestedData) {
        jsonData[`${this.luaObjectName}s`] = nestedData as Record<string, unknown>;
      }
    }

    if (!Object.keys(jsonData[`${this.luaObjectName}s`] ?? {}).length) {
      throw new Error('No json data');
    }
    const imageUrls = await getImageUrls(jsonData[`${this.luaObjectName}s`] as Record<string, { Image?: string }>);

    const blueprintData = await loadBlueprints();
    const things: T[] = [];

    const luaObjData = jsonData[`${this.luaObjectName}s`];
    if (luaObjData) {
      await Promise.all(
        Object.keys(luaObjData).map(async (thingName) => {
          const thingToTransform = luaObjData[thingName] as Record<string, unknown>;
          thingToTransform.Name ??= thingName;
          const transformedThing = await this.transformFunction(thingToTransform, imageUrls, blueprintData);
          if (transformedThing) {
            things.push(transformedThing);
          }
        })
      );
    }
    things.sort(nameCompare);
    if (!things.length) throw new Error(`scraped no ${this.luaObjectName}`);
    return things;
  }
}
