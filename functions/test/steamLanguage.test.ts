import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { searchLanguage, steamHits, steamLanguageOf, steamLanguageOfCover, STEAM_COUNTRY } from "../src/pictureSources";

/** Codex audit PX24 (Языки, 01.12.2026): Steam is asked in the reader's language, and a refresh keeps the cover it found. */

/** GetItems as Steam answered for The Witcher 3 on 03.12.2026, shortened to what is read. */
const witcher = (language: "english" | "japanese" | "ukrainian") => ({
  response: {
    store_items: [{
      appid: 292030,
      name: { english: "The Witcher 3: Wild Hunt — Remastered", japanese: "ウィッチャー３　ワイルドハント　リマスター", ukrainian: "Відьмак 3: Дикий гін — Перевидання" }[language],
      assets: {
        asset_url_format: "steam/apps/292030/${FILENAME}?t=1793900434",
        library_capsule: language === "ukrainian" ? "bfac20f7d1a1644301ef806fad2079b0e437f1f5/library_capsule_ukrainian.jpg" : "dd1c19c4e41b120ddfa35734cc31f79254c25082/library_capsule.jpg",
        library_capsule_2x: language === "ukrainian" ? "bfac20f7d1a1644301ef806fad2079b0e437f1f5/library_capsule_ukrainian_2x.jpg" : "dd1c19c4e41b120ddfa35734cc31f79254c25082/library_capsule_2x.jpg",
      },
    }],
  },
});

describe("Steam's language and region", () => {
  it("asks in the reader's language, English for one Steam does not have or none, always as from the US", () => {
    assert.equal(steamLanguageOf(searchLanguage("en-US")), "english");
    assert.equal(steamLanguageOf(searchLanguage("ja")), "japanese");
    assert.equal(steamLanguageOf(searchLanguage("uk-UA")), "ukrainian");
    assert.equal(steamLanguageOf(searchLanguage("pt-BR")), "brazilian");
    assert.equal(steamLanguageOf(searchLanguage("zh-TW")), "tchinese");
    assert.equal(steamLanguageOf(searchLanguage("ka")), "english");
    assert.equal(steamLanguageOf(searchLanguage(undefined)), "english");
    assert.equal(STEAM_COUNTRY, "US");
  });

  it("gives the names, and the covers Steam has, in that language", () => {
    const [ja] = steamHits([292030], witcher("japanese"));
    const [uk] = steamHits([292030], witcher("ukrainian"));
    assert.equal(ja?.title, "ウィッチャー３　ワイルドハント　リマスター");
    assert.match(ja?.imageUrl ?? "", /library_capsule_2x\.jpg/);
    assert.equal(uk?.title, "Відьмак 3: Дикий гін — Перевидання");
    assert.match(uk?.imageUrl ?? "", /library_capsule_ukrainian_2x\.jpg/);
  });

  it("refreshes a cover in the language its file was found in, so the same one comes back", () => {
    const [uk] = steamHits([292030], witcher("ukrainian"));
    const [en] = steamHits([292030], witcher("english"));
    assert.equal(steamLanguageOfCover(uk!.imageUrl!), "ukrainian");
    assert.equal(steamLanguageOfCover(en!.imageUrl!), "english");
    assert.equal(steamLanguageOfCover("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/library_600x900_2x.jpg?t=1"), "english");
    const [again] = steamHits([292030], witcher(steamLanguageOfCover(uk!.imageUrl!) as "ukrainian"));
    assert.equal(again?.imageUrl, uk?.imageUrl);
  });
});
