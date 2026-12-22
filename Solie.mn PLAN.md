# Solie: системийн зохиомж ба төлөвлөгөө

Огноо: 2026-12-22. Хувилбар 2. Өмнөх төлөвлөгөөг бүтнээр нь орлоно.
Энэ файл VS Code дахь Claude-д зориулагдсан. Ажил эхлэхийн өмнө бүтнээр нь унш.

**Агуулга**
[0 Заавар](#0-claude-д-өгөх-заавар) · [1 Зорилго](#1-зорилго-ба-хүрээ) · [2 Шаардлага](#2-системийн-шаардлага) · [3 Архитектур](#3-ерөнхий-архитектур) · [4 Зохиомж](#4-системийн-зохиомж) · [5 Ангилал, байршил](#5-ангилал-байршил-зай) · [6 Үйлдлийн дараалал](#6-үйлдлийн-дараалал) · [7 Өгөгдлийн сан](#7-өгөгдлийн-сангийн-зохиомж) · [8 API](#8-api) · [9 Дэлгэц](#9-дэлгэцүүд) · [10 Аюулгүй байдал](#10-аюулгүй-байдал-хууль) · [11 Суулгалт](#11-суулгалт-ажиллагаа-docker-гүй) · [12 Хуулах код](#12-бэлэн-кодоос-хуулах) · [13 Үе шат](#13-үе-шат) · [14 Эрсдэл](#14-эрсдэл) · [15 Нээлттэй шийдвэр](#15-нээлттэй-шийдвэр) · [16 Эхлэх](#16-эхлэх)

## 0. Claude-д өгөх заавар

1. **Solie бол тусдаа төсөл.** Бүх код `` C:\`PROJECTS\Solie.mn `` дотор байна. Өөрийн git repo, өгөгдлийн сан, сервертэй.
2. **Технологи тогтсон:** вэб нь **Next.js**, API нь **Express.js**, сан нь **PostgreSQL**. **Docker ашиглахгүй. Prisma болон бусад ORM, query builder (Sequelize, TypeORM, Drizzle, Knex …) ашиглахгүй:** `pg` драйвер, гараар бичсэн SQL, гараар бичсэн migration.
3. **Мобайл апп дараа нэмэгдэнэ.** Бизнесийн бүх дүрэм API-д байна. Next.js-д дүрэм бичихгүй, сантай шууд холбогдохгүй.
4. **Webmix-д юу ч бүү өөрчил.** `` C:\`PROJECTS\Webmix `` болон `` C:\`PROJECTS\Barter `` хавтас зөвхөн **унших** эх сурвалж. Кодыг хуулна (§12), import, симлинк, npm link-ээр холбохгүй.
5. `.env`, нууц түлхүүр, хэрэглэгчийн өгөгдлийг бүү хуул. Solie бүх нууцаа шинээр үүсгэнэ.
6. §13-ын үе шатыг дарааллаар нь хий. «Дууссан гэх шалгуур» биелсний дараа дараагийнх руу ор.
7. §15-ын нээлттэй шийдвэрийг хэрэглэгчээс асуу. Хариу ирээгүй бол түр утгыг ашигла.
8. Дэлгэц дээрх бичвэр монголоор, богино, энгийн. Код, комментын хэл англи.
9. Daangn, Karrot-ын лого, зураг, текст, дизайныг бүү хуул. Зөвхөн санаа авна.
10. Кодын файл 300 мөр орчим, дээд тал нь 600.
11. **Нэр нь Solie, домэйн solie.mn** (хэрэглэгч баталсан, 2026-12-22). Код, дэлгэц, сан бүгдэд `Solie` / `solie` гэж бичнэ.

## 1. Зорилго ба хүрээ

Ойр хавийн хүмүүс бараагаа **бараагаар солих** (бартер) вэб, дараа нь апп. Үндсэн зорилго бартер боловч гурван нэмэлт арга бий.

| Арга | Юу | Дууссаны төлөв |
|---|---|---|
| **Солино** | Бараагаар солино. Зөрүү мөнгө тохирч болно | Солигдсон |
| **Зарна** | Тогтсон үнээр зарна | Зарагдсан |
| **Үнэ санал болгоно** | Сонирхсон хүн өөрийн үнээ санал болгоно. Эзэн зөвшөөрнө, татгалзана, эсвэл өөр үнэ хэлнэ | Зарагдсан |
| **Үнэгүй өгнө** | Мөнгө, бараа авахгүй. Хүсэлт гаргасан хүмүүсээс эзэн нэгийг сонгоно | Өгсөн |

Нэг зар Солино, Зарна, Үнэ санал болгоно гурвыг хослуулж болно. «Үнэгүй өгнө» нь дангаараа.

**Мөн багтана:** хэрэгтэй зүйлсийн жагсаалт ба alert, ойрхон шинэ зарын alert, бүртгэлтэй хүмүүсийн чат (текст, зураг), үнэлгээ, гомдол, блок, админ.

**Эхний хувилбарт хийхгүй:** систем доторх төлбөр, хүргэлт, дуудлага худалдаа, ажлын зар, гурван талт солилцоо (А→Б→В→А), AI тааруулалт.

**Хэрэглэгчийн төрөл**

| Төрөл | Юу хийж чадах |
|---|---|
| Зочин | Зар үзэх, хайх, шүүх, зайгаар харах |
| Хэрэглэгч | Зар, хэрэгтэй зүйл, санал, чат, үнэлгээ, гомдол |
| Модератор | Гомдол шийдэх, зар нуух, хэрэглэгч блоклох |
| Админ | Дээрх бүгд + ангилал, байршил, үгийн сан, ажилтны эрх |

## 2. Системийн шаардлага

### 2.1 Функциональ шаардлага

| Код | Шаардлага | Шат |
|---|---|---|
| **Бүртгэл** | | |
| F-01 | Утас + 6 оронтой кодоор бүртгүүлж, нэвтэрнэ. Хөгжүүлэлтийн үед имэйл код | 1 |
| F-02 | Гарах, бүх төхөөрөмжөөс гарах, бүртгэлээ устгах | 1 |
| F-03 | Профайл: нэр, зураг, байршил, үнэлгээ, хийсэн солилцооны тоо | 1 |
| **Зар** | | |
| F-10 | 1–10 зурагтай зар: гарчиг, ангилал, барааны байдал, тайлбар, байршил | 2 |
| F-11 | Аргаа сонгоно: Солино / Зарна / Үнэ санал болгоно / Үнэгүй өгнө (дүрэм §4.2) | 2 |
| F-12 | Ангилал бүрийн нэмэлт талбар (утасны санах ой, машины он …) | 2 |
| F-13 | Ноорог хадгалах, засах, түр нуух, дахин дээш гаргах (өдөрт 1), хаах | 2 |
| F-14 | Хадгалсан зар (♡) | 2 |
| **Хайх** | | |
| F-20 | Хоёр түвшний ангиллаар үзэх | 2 |
| F-21 | **Аймаг / нийслэл → сум / дүүрэг → баг / хороогоор** шүүх | 2 |
| F-22 | **«Надаас … км»**: 1, 3, 5, 10, 25, 50, 100 км; зар бүр дээр зай | 2 |
| F-23 | Түлхүүр үг, үнийн хязгаар, арга, барааны байдал, нэмэлт талбараар шүүх | 2 |
| F-24 | Эрэмбэ: шинэ, ойр, хямд, үнэтэй | 2 |
| F-25 | «Үнэгүй» тусдаа хэсэг, нүүр хуудас болон ангиллын эхэнд | 2 |
| **Хэрэгтэй зүйлс** | | |
| F-30 | Хэрэгтэй зүйлээ бичнэ: нэр, ангилал, дээд үнэ, хаанаас (км, эсвэл аймаг / дүүрэг) | 2 |
| F-31 | Хэн нэгэн тохирох зар оруулахад мэдэгдэл очно | 2 |
| F-32 | Хоёр хүн бие биеийн хэрэгтэй зүйлтэй бол хоёуланд нь «Таарлаа!» | 2 |
| **Санал** | | |
| F-40 | Солих санал: өөрийн нэг буюу хэд хэдэн зар + зөрүү мөнгө (хэн нэмж өгөх нь) | 3 |
| F-41 | **Үнийн санал**: мөнгөн дүн | 3 |
| F-42 | Үнэгүй зарт «Авъя» хүсэлт | 3 |
| F-43 | Зөвшөөрөх, татгалзах, өөр санал тавих, цуцлах | 3 |
| F-44 | Хоёр тал баталбал дуусна, бие биеэ үнэлнэ | 3 |
| **Чат, мэдэгдэл** | | |
| F-50 | Зараас эхэлсэн ганцаарчилсан чат: текст, зураг, саналын карт, уншсан тэмдэг | 3 |
| F-51 | Чатын зураг хугацаандаа автоматаар устана | 3 |
| F-52 | Мэдэгдэл: сайт дотор, имэйл; аппад push | 2, 4 |
| F-53 | Төрлөөр унтраах, чимээгүй цаг, өдрийн дээд тоо | 2 |
| **Хяналт** | | |
| F-60 | Гомдол, блок | 5 |
| F-61 | Админ: гомдлын дараалал, зар, хэрэглэгч, ангилал, байршил, ижил утгатай үг, хориотой үг, үйлдлийн түүх | 5 |

### 2.2 Функциональ бус шаардлага

Тоонууд нь зорилт. 6-р шатны туршилтаар хэмжиж баталгаажуулна.

| Код | Шаардлага | Зорилт |
|---|---|---|
| N-01 | Жагсаалтын API-ийн хариу | 95% нь 300 мс-ээс доош, 100 000 идэвхтэй зартай үед |
| N-02 | Чатын мессеж нөгөө талд хүрэх | 1 секунд дотор (хоёулаа холбогдсон үед) |
| N-03 | Хэрэгтэй зүйлийн alert | Зар нийтэлснээс 1 минут дотор (чимээгүй цагаас бусад үед) |
| N-04 | Нэгэн зэрэг холбогдсон хэрэглэгч | Нэг сервер дээр 1 000 |
| N-05 | Ажиллагаа | Сард 99.5% |
| N-06 | Нөөцлөлт | Өдөр бүр; сэргээлтийг улиралд нэг удаа туршина |
| N-07 | Дэлгэц | 375, 768, 1280px-д хэвтээ гүйлт, давхцалгүй |
| N-08 | Хүртээмж | Гараар удирдана, хүрэх талбай ≥ 44px, текстийн тодрол ≥ 4.5 : 1 |
| N-09 | Хайлтын систем | Нийтийн зар сервер талд зурагдана, sitemap, OG зурагтай |
| N-10 | Мобайлд бэлэн | API нь вэбээс хамааралгүй, хувилбартай (`/api/v1`) |
| N-11 | Цаг | Санд UTC, харуулахдаа Улаанбаатар |
| N-12 | Хувийн нууц | Утас, имэйл, координат бусдад гарахгүй |

## 3. Ерөнхий архитектур

```
   Хөтөч                         iOS / Android апп (4-р шат)
     │ https, wss                        │ https, wss
     └───────────────┬───────────────────┘
                     ▼
              nginx (TLS, gzip, хэмжээний хязгаар)
     ┌───────────────┼──────────────────────┐
     │ /             │ /api, /ws            │ /files (нийтийн зураг)
     ▼               ▼                      ▼
  Next.js  ─────▶  Express API          Файлын сан (диск)
  (SSR, UI)  HTTP   REST + WebSocket       public/  private/
  :3100             :4100                     ▲
                     │        ┌───────────────┘
                     ▼        │
               PostgreSQL ◀── Worker (арын ажил, тусдаа Node процесс)
          PostGIS, pg_trgm    тааруулах, мэдэгдэх, цэвэрлэх
                                   │
                                   ▼
                        SMS · Имэйл · APNs · FCM
```

| Хэсэг | Үүрэг | Хийхгүй зүйл |
|---|---|---|
| **Next.js** | Хуудас зурах, SEO, UI | Сантай холбогдохгүй, дүрэм шалгахгүй |
| **Express API** | Бүх дүрэм, эрх, өгөгдөл, WebSocket | HTML буцаахгүй |
| **Worker** | Дараалалд орсон ажил: тааруулалт, мэдэгдэл, устгал | HTTP хүлээж авахгүй |
| **PostgreSQL** | Өгөгдөл, байршлын хайлт, ажлын дараалал | |
| **Файлын сан** | Зарын зураг нийтийн, чатын зураг хувийн | Чатын зургийг nginx шууд өгөхгүй |

**Гол шийдвэр ба шалтгаан**

| Шийдвэр | Яагаад |
|---|---|
| Вэб, апп нэг API-тай | Дүрэм нэг газар, апп нэмэхэд API дахин бичихгүй |
| Ажлын дарааллыг PostgreSQL дотор (`jobs`) | Redis зэрэг нэмэлт үйлчилгээ хэрэггүй; зар хадгалах, ажил үүсгэх нэг transaction |
| Зайг PostGIS-ээр | Индексээр хайдаг, километрээр зөв тооцдог |
| ORM-гүй | Шаардлага. Мөн түгжилт, байршлын query-г SQL-ээр шууд бичих нь ойлгомжтой |
| Нэг API процессоос эхэлнэ | Хангалттай. Олон процесс болоход чатын дохиог PostgreSQL `LISTEN / NOTIFY`-аар дамжуулна |

## 4. Системийн зохиомж

### 4.1 Хавтасны бүтэц

```
Solie.mn/
  CLAUDE.md   төлөвлөгөө .md
  api/
    index.js            HTTP + WebSocket эхлүүлэгч
    worker.js           арын ажил
    config/             env шалгах, pg pool
    core/               errors, jobs, idempotency, tx, logger, clock
    middleware/         auth, rateLimit, validate, errorHandler
    migrations/         0001_….sql
    seeds/              regions, categories, synonyms
    modules/
      auth/  users/  places/  regions/  categories/
      listings/  images/  search/  wants/  matching/
      offers/  chat/  notifications/  devices/
      reviews/  reports/  blocks/  admin/
    jobs/               нэг ажил = нэг файл
    scripts/            migrate.js, seed.js
    openapi.yaml
  web/
    src/app/            хуудсууд (App Router)
    src/features/       listings, search, offers, chat, wants …
    src/components/     Button, Sheet, Tabs, Field …
    src/lib/            api, session, socket, format, clock
  app/                  Expo (4-р шат)
```

API модуль бүр ижил бүтэцтэй: `routes.js` (хаяг, оролт шалгах) → `service.js` (дүрэм, transaction) → `repo.js` (зөвхөн SQL).

- SQL зөвхөн `repo.js`-д, утга үргэлж `$1, $2`-оор. Хэрэглэгчийн бичвэрийг SQL мөрт залгахгүй.
- Эрэмбэ, багана зэрэг сонголтыг зөвшөөрөгдсөн жагсаалтаас сонгоно.
- `pg` нь `BIGINT`-ийг мөр (string) болгон өгнө. API-д **id мөр**, **мөнгө тоо** хэлбэрээр гарна.
- Оролт шалгагч: `zod`. API JavaScript, вэб TypeScript.

### 4.2 Зарын аргын дүрэм

| Зар | is_free | accepts_swap | accepts_sale | accepts_offers | price |
|---|---|---|---|---|---|
| Зөвхөн солино | – | ✓ | – | – | заавал биш (баримжаа үнэ) |
| Солино эсвэл зарна | – | ✓ | ✓ | сонголт | заавал* |
| Зарна, тогтсон үнэ | – | – | ✓ | – | заавал |
| Зарна, үнэ санал болгоно | – | – | ✓ | ✓ | заавал* |
| Үнэгүй өгнө | ✓ | – | – | – | байхгүй |

\* `accepts_offers` асаалттай бол үнэ хоосон байж болно: «Үнээ санал болгоорой».

Шинэ зарт **Солино** урьдчилан сонгогдсон байна. Дүрмийг сан өөрөө шалгадаг (§7, `listings_way_ck` …).

**«Үнэгүй» нь ангилал уу?** Хэрэглэгчид ангилал шиг харагдана: ангиллын жагсаалтын эхэнд «Үнэгүй» плитка. Санд нь төлөв (`is_free`). Ингэснээр үнэгүй буйдан «Тавилга»-даа ч, «Үнэгүй»-д ч гарна.

### 4.3 Саналын дүрэм

| | Солих | Үнийн санал | Үнэгүй авах |
|---|---|---|---|
| `kind` | `swap` | `price` | `free` |
| Зар зөвшөөрсөн байх | `accepts_swap` | `accepts_sale` | `is_free` |
| Агуулга | Өөрийн 1–5 зар + зөрүү | Мөнгөн дүн | Богино тайлбар |
| Мөнгө | 0 буюу түүнээс их, аль ч талаас | > 0, авагчаас | 0 |

- `accepts_offers` унтраалттай бол үнийн санал зөвхөн зарын үнэтэй **тэнцүү** («Авъя» товч). Асаалттай бол дурын дүн.
- Үнийн саналын дүнг **зөвхөн зарын эзэн** харна. Бусдад «3 үнийн санал ирсэн» гэсэн тоо л харагдана. Дуудлага худалдаа биш: хамгийн өндөр үнэ автоматаар ялахгүй.
- Нэг хүн нэг зар дээр нэг л нээлттэй саналтай. Өөр санал тавихад хуучин нь `countered` болж шинэ мөр үүснэ, ингэснээр түүх үлдэнэ.
- Хариуг саналыг **тавиагүй** тал өгнө. Тавьсан хүн зөвхөн цуцална.
- Өөрийн зард, блоколсон хүний зард санал тавихгүй.
- 7 хоног хариугүй бол `expired`.
- **Solie мөнгө дамжуулахгүй.** Хүмүүс уулзахдаа өөрсдөө шилжүүлнэ. Саналын дэлгэц дээр тодорхой бичнэ.

### 4.4 Төлөв

```mermaid
stateDiagram-v2
  state "Зар" as L {
    [*] --> draft
    draft --> active: нийтлэх
    active --> hidden: түр нуух
    hidden --> active: гаргах
    active --> reserved: санал зөвшөөрсөн
    reserved --> active: тохироо цуцалсан
    reserved --> swapped: солигдсон
    reserved --> sold: зарагдсан
    reserved --> given: үнэгүй өгсөн
    active --> closed: эзэн хаасан
    active --> removed: модератор хассан
  }
```

```mermaid
stateDiagram-v2
  state "Санал" as O {
    [*] --> pending
    pending --> accepted: зөвшөөрсөн
    pending --> declined: татгалзсан
    pending --> countered: өөр санал
    pending --> cancelled: тавьсан хүн цуцалсан
    pending --> expired: 7 хоног
    pending --> closed: бараа өөр хүнд очсон
    accepted --> completed: хоёр тал баталсан
    accepted --> cancelled: аль нэг тал цуцалсан
  }
```

**Уулзсан ч баталгаажуулаагүй бол:** 7 хоногийн дараа сануулна. 14 хоногт нэг тал баталсан, нөгөө нь чимээгүй бол дууссанд тооцно. Хоёулаа чимээгүй бол цуцалж, зар `active` болно.

**Хуучирсан зар:** 60 хоног хөдөлгөөнгүй бол «Байгаа юу?» гэж асууна. 7 хоногт хариугүй бол `closed`.

### 4.5 Тааруулалт (хэрэгтэй зүйлс)

1. Бичвэрийг цэвэрлэнэ: жижиг үсэг, тэмдэгт арилгах, латиныг кириллтэй адилтгах («dugui» = «дугуй»).
2. Ижил утгатай үг: «утас» = «гар утас», «iPhone» = «айфон». Админаас нэмнэ.
3. Төстэй байдлыг `pg_trgm`-ийн `word_similarity`-ээр. Босгын түр утга 0.5, бодит жишээгээр тохируулна.
4. Арга, ангилал, дээд үнэ, байршил, блокоор шүүнэ (query §7.4).
5. Хоёр талдаа таарвал `mutual`.

Зарын эзэнд «Энэ барааг ойролцоо 12 хүн хайж байна» гэж харуулна, хэн болохыг нь биш. 3-аас цөөн бол тоог харуулахгүй.

### 4.6 Мэдэгдэл

| Үйл явдал | Бичвэр | Хэзээ |
|---|---|---|
| Харилцан таарсан | «Таарлаа! Хоёулаа солих боломжтой» | Шууд |
| Хэрэгтэй зүйл гарсан | «800 м: Хүүхдийн дугуй, солино» | Шууд |
| Ойролцоох шинэ зар | «Ойролцоо 6 шинэ зар» | Өдөрт нэг, багцаар |
| Санал ирсэн, хариу ирсэн | «Таны зард 120 000₮ санал ирлээ» | Шууд |
| Мессеж | «Бат: Маргааш болох уу?» | Чат нээлттэй биш үед |
| Уулзалтын сануулга, үнэлгээ | «Солилцоо болсон уу?» | §4.4 |

- Нэг зар нэг хүнд нэг удаа (`UNIQUE (user_id, listing_id)`).
- Чимээгүй цаг 22:00–08:00. Тэр үеийнх өглөө очно.
- Alert-ийн өдрийн дээд тоо 10; хэтэрвэл багцад орно. Санал, мессежид хамаарахгүй.
- iPhone-ы вэб push зөвхөн сайтыг нүүр дэлгэцэд нэмсэн үед ажилладаг тул бүрэн alert нь аппаар. Апп гартал сайт доторх мэдэгдэл + имэйл.

### 4.7 Чат ба хадгалах хугацаа

| Юу | Хугацаа |
|---|---|
| Чатын зураг | **30 хоног**, дараа нь автоматаар устана |
| Гомдолд орсон чатын зураг | Гомдол шийдэгдэх хүртэл |
| Чатын текст | 1 жил |
| Зарын зураг | Зар хаагдсанаас хойш 90 хоног |
| Зард холбоогүй түр зураг | 24 цаг |

- Зургийн урт тал 1280px, WebP, EXIF ба GPS устгана. Зураг бүр ойролцоогоор 150 KB гэж тооцвол өдөрт 1 000 зураг × 30 хоног ≈ 4.5 GB.
- Чатын зургийг API нэвтрэлт, ярианы гишүүнийг шалгаад өгнө. Нийтийн хаяггүй.
- Файл амжилттай устсаны **дараа** л `image_deleted_at` тавина. Дэлгэцэд «Зургийн хугацаа дууссан».
- Хугацааг чатын дэлгэц ба нууцлалын бодлогод бичнэ.

## 5. Ангилал, байршил, зай

### 5.1 Ангилал

Хоёр түвшин. Зар 2-р түвшинд орно. Эх өгөгдөл: `` C:\`PROJECTS\Barter\public\shared\catalog.js `` (өмнөх туршилтын төсөл; нэмэлт талбаруудтай нь хуулна).

| Ангилал | Дэд ангилал | Нэмэлт талбар |
|---|---|---|
| **Үнэгүй** (плитка, §4.2) | Бүх ангиллын үнэгүй зар | |
| Утас, таблет | Гар утас · Таблет · Ухаалаг цаг · Дагалдах хэрэгсэл | Брэнд, загвар, санах ой |
| Компьютер, консол | Зөөврийн · Суурин · Тоглоомын консол · Сэлбэг, дагалдах · Принтер, сканнер | Брэнд, загвар |
| Цахилгаан бараа | Фото, видео камер · ТВ, аудио · Гал тогооны · Угаалгын машин · Хөргөгч, хөлдөөгч · Тоос сорогч, индүү · Агааржуулагч, халаагуур · Бусад | Брэнд, загвар |
| Гэр ахуй, тавилга | Тавилга · Гал тогооны хэрэгсэл · Гэрэлтүүлэг, чимэглэл · Ор дэрний хэрэглэл · Монгол гэр | |
| Хүүхдийн бараа | Хувцас · Тэрэг, суудал · Тоглоом · Хүүхдийн тавилга | Хэмжээ |
| Хувцас, гоёл | Эрэгтэй · Эмэгтэй · Гутал · Цүнх, аксессуар · Цаг, үнэт эдлэл | Брэнд, хэмжээ |
| Спорт, хобби | Фитнес · Аялал, кемп · Өвлийн спорт · Хөгжмийн зэмсэг · Ном · Урлаг, гар урлал | Брэнд |
| Цуглуулга | Цуглуулгын карт · Зоос, марк · Эртний эдлэл · Пянз, CD, кассет · Бусад | |
| Багаж, материал | Цахилгаан багаж · Гар багаж · Тоног төхөөрөмж · Барилгын материал · Түлш | Брэнд, тоо ширхэг |
| Гоо сайхан | Гоо сайхны бүтээгдэхүүн · Үнэртэн · Эрүүл мэндийн хэрэгсэл | Брэнд |
| Тээврийн хэрэгсэл | Автомашин · Ачааны машин, механизм · Мотоцикл · Унадаг дугуй · Завь · Сэлбэг, дугуй обуд | Он, мотор, хайрцаг, гүйлт … |
| Үл хөдлөх | Орон сууц · Хашаа байшин · Газар · Оффис, худалдааны талбай · Гараж, агуулах | Өрөө, талбай, давхар |
| Мал амьтан, ургамал | Тэжээвэр амьтан · Мал · Ургамал, цэцэг · Тэжээл, хэрэгсэл | Нас, тоо |
| Бусад | Бусад зүйлс | |

- Ангилал бүр `is_active` тэмдэгтэй, админ асааж унтраана. **Үл хөдлөх, тэжээвэр амьтан, мал, эрүүл мэндийн хэрэгсэл** эхэндээ **унтраалттай**: хууль, хориотой барааны шалгалтын дараа шийднэ (§15).
- Нэмэлт талбарын тодорхойлолт `categories.fields`-д, утга нь `listings.attrs`-д. API утгыг тодорхойлолтоор нь шалгана.

```json
[{ "key": "storage", "label": "Санах ой", "type": "select",
   "options": ["64GB", "128GB", "256GB", "512GB"], "required": false, "filter": true }]
```

### 5.2 Аймаг, сум, дүүрэг

| Түвшин | Юу | Тоо |
|---|---|---|
| 1 | Нийслэл, аймаг | 1 + 21 |
| 2 | Дүүрэг, сум | 9 + 330 |
| 3 | Хороо, баг | Сонголт. Эхэндээ зөвхөн УБ-ын хороо |

- **Эх өгөгдөл:** 1, 2-р түвшний нэр, код, хил: HDX дээрх «Mongolia – Subnational Administrative Boundaries» (COD-AB, эх нь Үндэсний статистикийн хороо). 22 нэгж, 339 сум / дүүрэг гэж бүртгэгдсэн. Татахдаа лиценз, монгол нэрийг шалга; кирилл нэр байхгүй бол албан ёсны жагсаалтаас нөхнө. **Сумын нэрийг санамжаараа бүү бич.**
- Хорооны тоо өөрчлөгддөг. `Barter\public\shared\locations.js`-д байгаа тоог албан эх сурвалжтай тулгаад оруулна.
- Зар дээр 2-р түвшин **заавал**, 3-р түвшин сонголт.
- Газрын зураг дээр цэг тавихад сум / дүүргийг хилээр нь автоматаар бөглөнө (`ST_Contains`). Цэг өгөөгүй бол сонгосон сум / дүүргийн төвийг авч, «ойролцоогоор» гэж тэмдэглэнэ.
- Сонгогч: Аймаг / нийслэл → Сум / дүүрэг → Хороо, нэрээр хайх талбартай. Сүүлийн сонголтыг санана.

### 5.3 «Надаас хэдэн км»

1. «Ойролцоо» дарахад хөтөч, апп байршлын зөвшөөрөл асууна. Хуудас нээгдмэгц асуухгүй.
2. Зөвшөөрвөл тэр цэгээс, үгүй бол хадгалсан байршлаас (Гэр, Ажил), тэр ч байхгүй бол сонгосон сум / дүүргийн төвөөс тооцно. Аль нь болохыг дэлгэцэд бичнэ: «Гэрээс 3 км».
3. Радиус: 1 / 3 / 5 / 10 / 25 / 50 / 100 км / Бүгд. Аймаг, дүүргийн шүүлттэй хамт ажиллана.
4. Харуулах: `< 500 м`, `800 м`, `2.3 км`, `24 км`. Шулуун зай, замын урт биш.

**Нууцлал**
- Бүх хадгалсан цэгийг (зар, Гэр, Ажил) хадгалахын **өмнө** ойролцоогоор 300 м-ийн торонд бөөрөнхийлнө. Яг цэгийг санд бичихгүй.
- Зайг бөөрөнхийлсөн цэгээс тооцдог тул олон газраас хэмжиж яг хаягийг олж чадахгүй.
- API координатыг бусдад хэзээ ч өгөхгүй: зай ба дүүргийн нэр л.
- «Надаас» хайлтын цэгийг хөтөч өөрөө 3 орон хүртэл бөөрөнхийлж (≈100 м) илгээнэ, санд хадгалахгүй, логт бичихгүй.
- Хүнийг арын горимд мөшгихгүй.

```js
// ~300 m grid, applied before saving any point
export function snapPoint(lat, lng) {
  const latStep = 0.0027;
  const la = Math.round(lat / latStep) * latStep;
  const lngStep = latStep / Math.cos((la * Math.PI) / 180);
  return { lat: la, lng: Math.round(lng / lngStep) * lngStep };
}
```

## 6. Үйлдлийн дараалал

### 6.1 Бүртгүүлэх, нэвтрэх

```mermaid
sequenceDiagram
  participant C as Вэб / Апп
  participant A as Express API
  participant D as PostgreSQL
  participant W as Worker
  C->>A: POST /auth/otp {phone}
  A->>D: хязгаар шалгах, кодын hash хадгалах, ажил үүсгэх
  A-->>C: 202 (бүртгэлтэй эсэхийг хэлэхгүй)
  W->>D: ажил авах
  W-->>C: SMS / имэйл код
  C->>A: POST /auth/verify {phone, code, client}
  A->>D: код шалгах, хэрэглэгч олох эсвэл үүсгэх, session нээх
  A-->>C: access token + refresh token
```

- Access token 15 минут. Refresh token 60 хоног, хэрэглэх бүрд солигдоно. Хуучин refresh token дахин ирвэл session-ийг хаана.
- **Вэб:** refresh token `httpOnly`, `Secure`, `SameSite=Strict` cookie-д; access token зөвхөн санах ойд. **Апп:** refresh token хариуны биед, Keychain / Keystore-д хадгална.

### 6.2 Зар оруулах

1. Зураг сонгоно. Файл бүр `POST /images` рүү тусдаа явж, шалгагдаж, багасаж, түр хадгалагдана.
2. Ангилал сонгоно. Нэмэлт талбар нь гарч ирнэ.
3. Арга сонгоно: Солино (анхны) · Зарна · Үнэ санал болгоно · Үнэгүй өгнө. Үнэ зөвхөн хэрэгтэй үед гарна.
4. Байршил: хадгалсан газар эсвэл газрын зураг. Сум / дүүрэг өөрөө бөглөгдөнө.
5. `POST /listings`. API нэг transaction дотор:
   1. оролт, ангиллын талбар, хориотой үг шалгах;
   2. цэгийг бөөрөнхийлөх, `search_text` бэлтгэх;
   3. зар бичих, зургуудыг холбох (зөвхөн өөрийн, холбоогүй зураг);
   4. `match_listing` ажил үүсгэх.
6. Хариу шууд буцна. Тааруулалт хүлээлгэхгүй.

### 6.3 Хэрэгтэй зүйл таарах

```mermaid
sequenceDiagram
  participant A as Зар оруулагч
  participant S as Express API
  participant D as PostgreSQL
  participant W as Worker
  participant B as Хайж байсан хүн
  A->>S: Зар нийтлэх
  S->>D: зар + match_listing ажил (нэг transaction)
  S-->>A: Нийтлэгдлээ
  W->>D: ажил авах, таарах wants хайх
  W->>D: matches бичих (нэг хүнд нэг удаа)
  alt чимээгүй цаг эсвэл өдрийн тоо дүүрсэн
    W->>D: хойшлуулах / багцад үлдээх
  else
    W-->>B: Мэдэгдэл
  end
  B->>S: Зар нээх, санал тавих
```

Гарчиг, ангилал, үнэ, арга, байршил өөрчлөгдөхөд дахин тааруулна. Шинэ want нэмэхэд **одоо байгаа** тохирох зарыг шууд харуулна.

### 6.4 Санал → солилцоо

```mermaid
sequenceDiagram
  participant B as Санал тавигч
  participant S as Express API
  participant D as PostgreSQL
  participant A as Зарын эзэн
  B->>S: POST /listings/:id/offers (Idempotency-Key)
  S->>D: дүрэм шалгах, санал + чатын карт бичих
  S-->>A: Мэдэгдэл
  A->>S: Өөр санал: +50 000₮
  S->>D: хуучин countered, шинэ pending
  S-->>B: Мэдэгдэл
  B->>S: Зөвшөөрөх
  S->>D: бүх зарыг id-гийн дарааллаар FOR UPDATE түгжих
  alt бүгд active
    S->>D: санал accepted, зарууд reserved
    S-->>A: Тохирлоо
  else аль нэг нь өөр тохироонд орсон
    S-->>B: 409 LISTING_NOT_AVAILABLE
  end
  Note over A,B: Уулзаж солино
  A->>S: Болсон
  B->>S: Болсон
  S->>D: completed, зарууд swapped, бусад нээлттэй санал closed
```

**Үнийн санал** мөн адил: `kind = price`, `offer_items`-д зөвхөн эзний зар орно, дуусахад `sold`. **Үнэгүй:** `kind = free`, эзэн хүсэлтүүдээс нэгийг зөвшөөрнө, дуусахад `given`.

**Зөвшөөрөх transaction** (бартер, үнэ, үнэгүй гурвуулаа):
1. Саналын `offer_items`-ийн бүх зарыг `ORDER BY id FOR UPDATE` түгжинэ. Дараалал тогтмол тул deadlock гарахгүй.
2. **Дараа нь** саналын мөрийг `FOR UPDATE` түгжиж, төлөв `pending`, хугацаа дуусаагүй, хариулагч зөв эсэхийг шалгана.
3. Бүх зар `active` биш бол 409.
4. Санал `accepted`, зарууд `reserved` + `deal_offer_id`.
5. Чатад системийн мөр, мэдэгдлийн ажил.

Өөр хүмүүсийн `pending` санал хэвээр үлдэнэ: тохироо цуцлагдвал эзэн тэдгээрээс сонгож болно.

### 6.5 Чат

1. Клиент `POST /ws-ticket`-ээр 30 секундын нэг удаагийн тасалбар аваад `/ws?ticket=…` холбогдоно. Access token URL-д орохгүй.
2. Мессежийг **REST**-ээр илгээнэ (`POST /conversations/:id/messages`, `client_id`-тай). API эхлээд санд бичээд дараа нь нөгөө талын холболт руу дохио өгнө.
3. WebSocket зөвхөн дохио дамжуулна: шинэ мессеж, уншсан, саналын өөрчлөлт.
4. Холболт тасарч сэргэхэд клиент `?after=<сүүлийн id>`-аар дутууг татна. Мессеж алдагдахгүй.
5. `client_id` давхардвал хуучин мессежийг буцаана.

### 6.6 Арын ажил

| Ажил | Хэзээ |
|---|---|
| `send_otp` | Код хүсэх үед |
| `match_listing` | Зар нийтлэх, засах үед |
| `notify` | Үйл явдал бүрд: сайт дотор, имэйл, push |
| `nearby_digest` | Өдөр бүр 18:00 |
| `offers_expire` | 10 минут тутам |
| `deals_remind` | Өдөр бүр 10:00 (§4.4) |
| `listings_stale`, `wants_ask_again` | Өдөр бүр 11:00 |
| `chat_images_cleanup`, `files_cleanup`, `messages_cleanup` | Шөнө бүр 03:00 |
| `rows_cleanup` (otp, session, idempotency, дууссан ажил) | Шөнө бүр 04:00 |

- Цаг Улаанбаатараар. Тогтмол ажил `unique_key`-тэй тул давхар орохгүй.
- Алдаа гарвал 1, 5, 25, 60 минутын дараа дахин оролдоно. 5 удаа бүтэхгүй бол `failed`, админд харагдана.
- 10 минутаас удаан `running` ажлыг буцааж дараалалд оруулна. Тиймээс ажил бүр хоёр удаа ажиллахад аюулгүй байх ёстой.

## 7. Өгөгдлийн сангийн зохиомж

Энэ хэсгийн SQL-ийг 2026-12-22-нд PostgreSQL + PostGIS + `pg_trgm` дээр (PGlite) ажиллуулж шалгасан: хүснэгтүүд үүссэн, буруу өгөгдлийг буцаасан, хоёр үндсэн query зөв хариу өгсөн. Хурдыг бодит хэмжээний өгөгдөл дээр хэмжээгүй (N-01-ийг 2-р шатанд `EXPLAIN ANALYZE`-ээр шалга).

### 7.1 Хамаарал

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ devices : has
  users ||--o{ user_places : saves
  users ||--o{ listings : posts
  users ||--o{ wants : needs
  users ||--o{ notifications : gets
  regions ||--o{ regions : contains
  regions ||--o{ listings : locates
  categories ||--o{ categories : contains
  categories ||--o{ listings : groups
  listings ||--o{ listing_images : shows
  listings ||--o{ favorites : saved_as
  listings ||--o{ matches : fits
  wants ||--o{ matches : fits
  listings ||--o{ offers : receives
  offers ||--o{ offer_items : includes
  listings ||--o{ offer_items : given_in
  offers ||--o{ reviews : rated_by
  listings ||--o{ conversations : starts
  conversations ||--o{ messages : holds
  offers ||--o{ messages : shown_in
```

### 7.2 Хүснэгтүүд

| Бүлэг | Хүснэгт |
|---|---|
| Лавлах | `regions`, `categories`, `synonyms`, `banned_words` |
| Хэрэглэгч | `users`, `otps`, `sessions`, `devices`, `user_places` |
| Зар | `listings`, `listing_images`, `favorites` |
| Хэрэгтэй зүйлс | `wants`, `matches` |
| Санал | `offers`, `offer_items`, `reviews` |
| Чат | `conversations`, `messages` |
| Хяналт | `blocks`, `reports`, `audit_logs` |
| Систем | `notifications`, `notification_prefs`, `jobs`, `idempotency_keys` |

### 7.3 Бүтэц (DDL)

Блок бүр нэг migration файл.

```sql
-- 0001_extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

```sql
-- 0002_regions_categories
CREATE TABLE regions (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id   INTEGER REFERENCES regions(id) ON DELETE RESTRICT,
  level       SMALLINT NOT NULL CHECK (level IN (1, 2, 3)),  -- 1 аймаг/нийслэл, 2 сум/дүүрэг, 3 баг/хороо
  kind        TEXT NOT NULL CHECK (kind IN ('capital','aimag','soum','district','bag','khoroo')),
  code        TEXT UNIQUE,                                   -- COD-AB P-code; баг/хороонд NULL байж болно
  name        TEXT NOT NULL,
  center      geography(Point, 4326),
  boundary    geometry(MultiPolygon, 4326),                  -- 1, 2-р түвшинд
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK ((level = 1) = (parent_id IS NULL)),
  UNIQUE (parent_id, name)
);
CREATE INDEX regions_boundary_gix ON regions USING GIST (boundary);

CREATE TABLE categories (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id   INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  icon        TEXT,
  fields      JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(fields) = 'array'), -- нэмэлт талбарын тодорхойлолт
  has_condition BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX categories_parent_idx ON categories (parent_id, sort_order);
```

```sql
-- 0003_users_auth
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone         TEXT UNIQUE,                 -- +976XXXXXXXX
  email         TEXT,
  display_name  TEXT NOT NULL DEFAULT '',
  avatar_file   TEXT,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  region_id     INTEGER REFERENCES regions(id),
  rating_avg    NUMERIC(3,2),
  rating_count  INTEGER NOT NULL DEFAULT 0,
  deals_count   INTEGER NOT NULL DEFAULT 0,
  verified_at   TIMESTAMPTZ,
  last_seen_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at    TIMESTAMPTZ,
  CHECK (status = 'deleted' OR phone IS NOT NULL OR email IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE otps (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target      TEXT NOT NULL,                 -- утас эсвэл имэйл
  channel     TEXT NOT NULL CHECK (channel IN ('sms','email')),
  code_hash   TEXT NOT NULL,
  attempts    SMALLINT NOT NULL DEFAULT 0,
  ip          INET,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX otps_target_idx ON otps (target, created_at DESC);

CREATE TABLE sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client        TEXT NOT NULL CHECK (client IN ('web','ios','android')),
  refresh_hash  TEXT NOT NULL UNIQUE,
  prev_hash     TEXT,                        -- өмнөх token дахин ирвэл хулгайлагдсан гэж үзнэ
  user_agent    TEXT,
  ip            INET,
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE devices (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id  UUID REFERENCES sessions(id) ON DELETE CASCADE,
  platform    TEXT NOT NULL CHECK (platform IN ('ios','android')),
  push_token  TEXT NOT NULL UNIQUE,
  app_version TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX devices_user_idx ON devices (user_id);

CREATE TABLE user_places (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,                 -- Гэр, Ажил
  point       geography(Point, 4326) NOT NULL, -- ~300 м-т бөөрөнхийлсөн
  region_id   INTEGER REFERENCES regions(id),
  radius_m    INTEGER NOT NULL DEFAULT 3000 CHECK (radius_m BETWEEN 500 AND 100000),
  notify      BOOLEAN NOT NULL DEFAULT TRUE, -- ойрхон шинэ зарын багц мэдэгдэл
  is_default  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_places_user_idx ON user_places (user_id);
CREATE INDEX user_places_point_gix ON user_places USING GIST (point);
CREATE UNIQUE INDEX user_places_default_uq ON user_places (user_id) WHERE is_default;
```

```sql
-- 0004_listings
CREATE TABLE listings (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id),
  category_id    INTEGER NOT NULL REFERENCES categories(id),
  title          TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 100),
  body           TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  search_text    TEXT NOT NULL DEFAULT '',   -- API цэвэрлэж бичнэ
  condition      TEXT CHECK (condition IN ('new','like_new','used','repair')),
  attrs          JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(attrs) = 'object'),
  -- хэрхэн өгөх
  is_free        BOOLEAN NOT NULL DEFAULT FALSE,
  accepts_swap   BOOLEAN NOT NULL DEFAULT TRUE,
  accepts_sale   BOOLEAN NOT NULL DEFAULT FALSE,
  accepts_offers BOOLEAN NOT NULL DEFAULT FALSE,  -- өөр үнэ санал болгож болно
  price          BIGINT CHECK (price > 0),        -- зарах үнэ эсвэл бартерын баримжаа үнэ, ₮
  -- хаана
  region_id      INTEGER NOT NULL REFERENCES regions(id),  -- сум/дүүрэг
  subregion_id   INTEGER REFERENCES regions(id),           -- баг/хороо
  point          geography(Point, 4326) NOT NULL,          -- ~300 м-т бөөрөнхийлсөн
  -- төлөв
  status         TEXT NOT NULL DEFAULT 'draft'
                 CHECK (status IN ('draft','active','reserved','swapped','sold','given','closed','hidden','removed')),
  deal_offer_id  BIGINT,
  views          INTEGER NOT NULL DEFAULT 0,
  published_at   TIMESTAMPTZ,
  bumped_at      TIMESTAMPTZ,
  closed_at      TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT listings_way_ck CHECK (
    (is_free AND NOT accepts_swap AND NOT accepts_sale AND NOT accepts_offers AND price IS NULL)
    OR (NOT is_free AND (accepts_swap OR accepts_sale))
  ),
  CONSTRAINT listings_offers_ck CHECK (NOT accepts_offers OR accepts_sale),
  CONSTRAINT listings_price_ck CHECK (NOT accepts_sale OR accepts_offers OR price IS NOT NULL),
  CONSTRAINT listings_deal_ck CHECK (
    (status IN ('reserved','swapped','sold','given')) = (deal_offer_id IS NOT NULL)
  )
);
CREATE INDEX listings_feed_idx     ON listings (bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_category_idx ON listings (category_id, bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_region_idx   ON listings (region_id, bumped_at DESC, id DESC) WHERE status = 'active';
CREATE INDEX listings_free_idx     ON listings (bumped_at DESC, id DESC) WHERE status = 'active' AND is_free;
CREATE INDEX listings_point_gix    ON listings USING GIST (point) WHERE status = 'active';
CREATE INDEX listings_search_gin   ON listings USING GIN (search_text gin_trgm_ops) WHERE status = 'active';
CREATE INDEX listings_attrs_gin    ON listings USING GIN (attrs jsonb_path_ops) WHERE status = 'active';
CREATE INDEX listings_user_idx     ON listings (user_id, created_at DESC);

CREATE TABLE listing_images (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id  BIGINT REFERENCES listings(id) ON DELETE CASCADE,  -- NULL = түр хуулсан
  user_id     BIGINT NOT NULL REFERENCES users(id),
  file        TEXT NOT NULL UNIQUE,
  width       INTEGER NOT NULL,
  height      INTEGER NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX listing_images_listing_idx ON listing_images (listing_id, sort_order);
CREATE INDEX listing_images_orphan_idx  ON listing_images (created_at) WHERE listing_id IS NULL;

CREATE TABLE favorites (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id  BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX favorites_listing_idx ON favorites (listing_id);
```

```sql
-- 0005_wants_matches
CREATE TABLE wants (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text          TEXT NOT NULL CHECK (char_length(text) BETWEEN 2 AND 100),
  search_text   TEXT NOT NULL,
  category_id   INTEGER REFERENCES categories(id),
  max_price     BIGINT CHECK (max_price > 0),
  by_swap       BOOLEAN NOT NULL DEFAULT TRUE,
  by_buy        BOOLEAN NOT NULL DEFAULT TRUE,
  by_free       BOOLEAN NOT NULL DEFAULT TRUE,
  place_id      BIGINT REFERENCES user_places(id) ON DELETE SET NULL,
  radius_m      INTEGER CHECK (radius_m BETWEEN 500 AND 100000),   -- place_id-тэй хамт
  region_id     INTEGER REFERENCES regions(id),                    -- аймаг эсвэл сум/дүүргээр
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','found')),
  ask_again_at  TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '90 days',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (by_swap OR by_buy OR by_free)
);
CREATE INDEX wants_user_idx   ON wants (user_id, created_at DESC);
CREATE INDEX wants_search_gin ON wants USING GIN (search_text gin_trgm_ops) WHERE status = 'active';

CREATE TABLE synonyms (
  word       TEXT PRIMARY KEY,               -- цэвэрлэсэн хэлбэр
  canonical  TEXT NOT NULL
);

CREATE TABLE matches (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id   BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  want_id      BIGINT REFERENCES wants(id) ON DELETE CASCADE,   -- NULL = зөвхөн ойрхон
  kind         TEXT NOT NULL CHECK (kind IN ('mutual','want','nearby')),
  distance_m   INTEGER,
  score        REAL,
  notified_at  TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, listing_id)
);
CREATE INDEX matches_digest_idx ON matches (user_id, created_at) WHERE notified_at IS NULL AND dismissed_at IS NULL;
```

```sql
-- 0006_offers
CREATE TABLE offers (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id         BIGINT NOT NULL REFERENCES listings(id),   -- анхны зар
  kind               TEXT NOT NULL CHECK (kind IN ('swap','price','free')),
  owner_id           BIGINT NOT NULL REFERENCES users(id),      -- анхны зарын эзэн
  buyer_id           BIGINT NOT NULL REFERENCES users(id),      -- нөгөө тал
  made_by            BIGINT NOT NULL REFERENCES users(id),      -- энэ хувилбарыг тавьсан хүн
  parent_offer_id    BIGINT UNIQUE REFERENCES offers(id),       -- өөр саналын өмнөх хувилбар
  cash_amount        BIGINT NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
  cash_payer_id      BIGINT REFERENCES users(id),
  note               TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  status             TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','accepted','completed','declined','countered','cancelled','expired','closed')),
  owner_confirmed_at TIMESTAMPTZ,
  buyer_confirmed_at TIMESTAMPTZ,
  expires_at         TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '7 days',
  accepted_at        TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (owner_id <> buyer_id),
  CHECK (made_by IN (owner_id, buyer_id)),
  CHECK ((cash_amount > 0) = (cash_payer_id IS NOT NULL)),
  CHECK (cash_payer_id IS NULL OR cash_payer_id IN (owner_id, buyer_id)),
  CHECK (kind <> 'price' OR (cash_amount > 0 AND cash_payer_id = buyer_id)),
  CHECK (kind <> 'free'  OR cash_amount = 0),
  CHECK (status <> 'completed' OR completed_at IS NOT NULL)
);
-- нэг хүн нэг зар дээр нэг л нээлттэй саналтай
CREATE UNIQUE INDEX offers_open_uq ON offers (listing_id, buyer_id) WHERE status IN ('pending','accepted');
-- нэг зар дээр нэг л зөвшөөрсөн санал
CREATE UNIQUE INDEX offers_accepted_uq ON offers (listing_id) WHERE status = 'accepted';
CREATE INDEX offers_owner_idx  ON offers (owner_id, status, created_at DESC);
CREATE INDEX offers_buyer_idx  ON offers (buyer_id, status, created_at DESC);
CREATE INDEX offers_expiry_idx ON offers (expires_at) WHERE status = 'pending';

CREATE TABLE offer_items (                   -- бартерт хоёр талаас өгөх бүх зар
  offer_id    BIGINT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  listing_id  BIGINT NOT NULL REFERENCES listings(id),
  side        TEXT NOT NULL CHECK (side IN ('owner','buyer')),
  PRIMARY KEY (offer_id, listing_id)
);
CREATE INDEX offer_items_listing_idx ON offer_items (listing_id);

ALTER TABLE listings ADD CONSTRAINT listings_deal_offer_fk
  FOREIGN KEY (deal_offer_id) REFERENCES offers(id);

CREATE TABLE reviews (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id    BIGINT NOT NULL REFERENCES offers(id),
  from_user   BIGINT NOT NULL REFERENCES users(id),
  to_user     BIGINT NOT NULL REFERENCES users(id),
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (offer_id, from_user),
  CHECK (from_user <> to_user)
);
CREATE INDEX reviews_to_idx ON reviews (to_user, created_at DESC);
```

```sql
-- 0007_chat
CREATE TABLE conversations (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id       BIGINT NOT NULL REFERENCES listings(id),
  owner_id         BIGINT NOT NULL REFERENCES users(id),
  buyer_id         BIGINT NOT NULL REFERENCES users(id),
  owner_read_id    BIGINT NOT NULL DEFAULT 0,  -- уншсан сүүлийн мессеж
  buyer_read_id    BIGINT NOT NULL DEFAULT 0,
  last_message_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id),
  CHECK (owner_id <> buyer_id)
);
CREATE INDEX conversations_owner_idx ON conversations (owner_id, last_message_at DESC);
CREATE INDEX conversations_buyer_idx ON conversations (buyer_id, last_message_at DESC);

CREATE TABLE messages (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id  BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id        BIGINT REFERENCES users(id),     -- NULL = системийн мөр
  client_id        UUID,                            -- дахин илгээхэд давхардахгүй
  type             TEXT NOT NULL CHECK (type IN ('text','image','offer','system')),
  body             TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  offer_id         BIGINT REFERENCES offers(id),
  image_file       TEXT,
  image_width      INTEGER,
  image_height     INTEGER,
  image_deleted_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, sender_id, client_id),
  CHECK (type <> 'text'  OR body <> ''),
  CHECK (type <> 'offer' OR offer_id IS NOT NULL),
  CHECK (type <> 'image' OR image_file IS NOT NULL OR image_deleted_at IS NOT NULL)
);
CREATE INDEX messages_conv_idx  ON messages (conversation_id, id DESC);
CREATE INDEX messages_image_idx ON messages (created_at) WHERE image_file IS NOT NULL;
```

```sql
-- 0008_safety
CREATE TABLE blocks (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, blocked_id),
  CHECK (user_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks (blocked_id);

CREATE TABLE reports (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_id  BIGINT NOT NULL REFERENCES users(id),
  target_type  TEXT NOT NULL CHECK (target_type IN ('listing','user','conversation','review')),
  target_id    BIGINT NOT NULL,
  reason       TEXT NOT NULL CHECK (reason IN ('prohibited','fraud','fake','abuse','spam','other')),
  body         TEXT NOT NULL DEFAULT '' CHECK (char_length(body) <= 1000),
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','rejected')),
  handled_by   BIGINT REFERENCES users(id),
  resolution   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  handled_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX reports_open_uq ON reports (reporter_id, target_type, target_id) WHERE status = 'open';
CREATE INDEX reports_queue_idx  ON reports (created_at) WHERE status = 'open';
CREATE INDEX reports_target_idx ON reports (target_type, target_id);

CREATE TABLE banned_words (
  word    TEXT PRIMARY KEY,
  action  TEXT NOT NULL CHECK (action IN ('reject','review'))
);

CREATE TABLE audit_logs (                    -- админы үйлдэл бүр
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id     BIGINT REFERENCES users(id),
  action       TEXT NOT NULL,
  target_type  TEXT NOT NULL,
  target_id    BIGINT,
  detail       JSONB NOT NULL DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

```sql
-- 0009_notifications_jobs
CREATE TABLE notifications (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  data        JSONB NOT NULL DEFAULT '{}',   -- id-ууд; бичвэрийг харуулахдаа угсарна
  dedupe_key  TEXT,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_user_idx   ON notifications (user_id, id DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE notification_prefs (
  user_id      BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push         BOOLEAN NOT NULL DEFAULT TRUE,
  email        BOOLEAN NOT NULL DEFAULT TRUE,
  muted_types  TEXT[] NOT NULL DEFAULT '{}',
  quiet_from   TIME NOT NULL DEFAULT '22:00',
  quiet_to     TIME NOT NULL DEFAULT '08:00',
  daily_limit  SMALLINT NOT NULL DEFAULT 10
);

CREATE TABLE jobs (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type          TEXT NOT NULL,
  payload       JSONB NOT NULL DEFAULT '{}',
  status        TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  attempts      SMALLINT NOT NULL DEFAULT 0,
  max_attempts  SMALLINT NOT NULL DEFAULT 5,
  run_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at     TIMESTAMPTZ,
  unique_key    TEXT,
  last_error    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ
);
CREATE INDEX jobs_due_idx ON jobs (run_at, id) WHERE status = 'queued';
CREATE UNIQUE INDEX jobs_unique_uq ON jobs (unique_key) WHERE status IN ('queued','running');

CREATE TABLE idempotency_keys (
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key            TEXT NOT NULL,
  request_hash   TEXT NOT NULL,
  status_code    SMALLINT,                   -- NULL = боловсруулж байна
  response       JSONB,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
```

**Сангаар биш, API-аар шалгах дүрэм**
- Саналын бараа тухайн талынх, `active` эсэх; `offer_items`-д анхны зар `owner` талд заавал байх.
- `kind` нь зарын аргатай тохирох (§4.3).
- `attrs` нь ангиллын `fields`-тэй, `region_id` 2-р түвшин, `subregion_id` түүний доторх эсэх.
- Хадгалсан газрыг устгахад түүн дээр тулгуурласан want-ыг `paused` болгоно.
- `rating_avg`, `rating_count`, `deals_count`-ыг үнэлгээ, солилцоо бичих transaction дотор шинэчилнэ.
- Бүртгэл устгахад мөрийг устгахгүй: нэр, утас, имэйл, зургийг арилгаж `deleted` болгоно, зарыг хаана, session, төхөөрөмж, байршил, want-ыг устгана.

### 7.4 Үндсэн query

**«Надаас хэдэн км», ойроос нь эрэмбэлсэн** (дараагийн хуудас `$6`, `$7`-оор; 21 дэх мөр нь «цааш бий» гэсэн тэмдэг):

```sql
-- $1 lng, $2 lat, $3 радиус (м), $4 ангиллын id (дэд ангиллаа багтаана), $5 хэрэглэгчийн id,
-- $6 / $7 өмнөх хуудасны сүүлийн зай ба id (эхний хуудсанд NULL)
WITH RECURSIVE cat AS (
  SELECT id FROM categories WHERE id = $4::int
  UNION ALL
  SELECT c.id FROM categories c JOIN cat ON c.parent_id = cat.id
), me AS (
  SELECT ST_SetSRID(ST_MakePoint($1::float8, $2::float8), 4326)::geography AS p
), found AS (
  SELECT l.id, l.title, l.price, l.is_free, l.accepts_swap, l.region_id,
         ST_Distance(l.point, me.p) AS distance_m
  FROM listings l CROSS JOIN me
  WHERE l.status = 'active'
    AND ST_DWithin(l.point, me.p, $3::float8)
    AND ($4::int IS NULL OR l.category_id IN (SELECT id FROM cat))
    AND NOT EXISTS (
      SELECT 1 FROM blocks b
      WHERE (b.user_id = $5::bigint AND b.blocked_id = l.user_id)
         OR (b.user_id = l.user_id AND b.blocked_id = $5::bigint))
)
SELECT * FROM found
WHERE $6::float8 IS NULL OR (distance_m, id) > ($6::float8, $7::bigint)
ORDER BY distance_m, id
LIMIT 21;
```

**Шинэ зард таарах хэрэгтэй зүйлс** (хүн бүрээс хамгийн сайн нэг):

```sql
-- $1 = шинэ зарын id, $2 = төстэй байдлын босго (түр утга 0.5)
SELECT DISTINCT ON (w.user_id)
       w.user_id, w.id AS want_id,
       word_similarity(w.search_text, l.search_text) AS score,
       CASE WHEN p.point IS NOT NULL THEN ST_Distance(p.point, l.point)::int END AS distance_m
FROM listings l
JOIN regions r ON r.id = l.region_id
JOIN wants w ON w.status = 'active' AND w.user_id <> l.user_id
LEFT JOIN user_places p ON p.id = w.place_id
WHERE l.id = $1 AND l.status = 'active'
  AND word_similarity(w.search_text, l.search_text) >= $2::real
  AND ((l.is_free AND w.by_free) OR (l.accepts_swap AND w.by_swap) OR (l.accepts_sale AND w.by_buy))
  AND (w.max_price IS NULL OR l.price IS NULL OR l.price <= w.max_price)
  AND (w.category_id IS NULL OR w.category_id = l.category_id
       OR w.category_id = (SELECT parent_id FROM categories WHERE id = l.category_id))
  AND (w.region_id IS NULL OR w.region_id IN (l.region_id, r.parent_id))
  AND (w.radius_m IS NULL OR ST_DWithin(p.point, l.point, w.radius_m))
  AND NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.user_id = w.user_id AND b.blocked_id = l.user_id)
       OR (b.user_id = l.user_id AND b.blocked_id = w.user_id))
ORDER BY w.user_id, score DESC, w.id;
```

Эрэмбэ «шинэ» бол `(bumped_at, id)`-аар, «үнэ» бол `(price, id)`-аар мөн ижил аргаар хуудаслана. `OFFSET` ашиглахгүй.

### 7.5 Migration дүрэм

- `api/migrations/NNNN_нэр.sql`, `npm run migrate` дарааллаар нь ажиллуулж `schema_migrations`-д бүртгэнэ.
- Ажилласан файлыг засахгүй, шинийг нэмнэ. Файл бүр нэг transaction.
- Лавлах өгөгдөл (`regions`, `categories`) `npm run seed`-ээр, хоёр удаа ажиллуулахад аюулгүй.
- Тест өөрийн `solie_test` санд ажиллана.

## 8. API

### 8.1 Дүрэм (вэб, апп хоёуланд)

- Суурь хаяг `/api/v1`. Хуучин аппыг эвдэх өөрчлөлт зөвхөн `/api/v2`-т. Талбар нэмэх нь эвдрэл биш; апп танихгүй талбарыг үл тооно.
- Нэвтрэлт: `Authorization: Bearer <access token>`, вэб, апп ижил.
- Хариу: `{ "data": …, "next": "<cursor>" | null }`. Алдаа: `{ "error": { "code": "LISTING_NOT_AVAILABLE", "message": "Энэ бараа өөр хүнтэй тохирсон байна", "fields": {} } }`. Апп `code`-оор шийднэ.
- Жагсаалт бүр cursor-той, нэг удаад 20.
- Санал, мессеж, зар үүсгэхэд `Idempotency-Key`: утасны сүлжээ тасарч дахин илгээхэд давхардахгүй.
- Апп `X-Client: ios/1.2.0` илгээнэ. Дэмжихээ больсон хувилбарт `426 UPDATE_REQUIRED`.
- Огноо ISO 8601 UTC. Мөнгө бүхэл төгрөг.
- Зураг хэд хэдэн хэмжээтэй: `{ "thumb": …, "medium": …, "large": …, "width": …, "height": … }`.
- `openapi.yaml` үнэний эх. Вэбийн төрлийг түүнээс үүсгэнэ, апп ч мөн.

### 8.2 Хаягууд

| Арга, хаяг | Юу | Эрх |
|---|---|---|
| `POST /auth/otp`, `/auth/verify`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all` | Нэвтрэлт | – |
| `GET, PATCH, DELETE /me` | Өөрийн бүртгэл | Хэрэглэгч |
| `GET, POST /me/places`, `PATCH, DELETE /me/places/:id` | Хадгалсан байршил | Хэрэглэгч |
| `GET /users/:id`, `/users/:id/listings`, `/users/:id/reviews` | Нийтийн профайл | – |
| `GET /config` | Апп эхлэхэд: доод хувилбар, хязгаар, радиусууд | – |
| `GET /categories`, `GET /regions?parent=`, `GET /regions/search?q=` | Лавлах (кэштэй) | – |
| `POST /regions/locate` | Цэгээс сум / дүүрэг | – |
| `GET /listings` | Жагсаалт, хайлт (доорх параметр) | – |
| `POST /listings/nearby` | «Надаас» хайлт. Цэг нь **биед**, URL болон логт үлдэхгүй | – |
| `GET /listings/:id` | Дэлгэрэнгүй | – |
| `POST /listings`, `PATCH, DELETE /listings/:id` | Үүсгэх, засах | Эзэн |
| `POST /listings/:id/publish`, `/hide`, `/bump`, `/close` | Төлөв | Эзэн |
| `PUT, DELETE /listings/:id/favorite`, `GET /me/favorites` | ♡ | Хэрэглэгч |
| `POST /images`, `DELETE /images/:id` | Зарын зураг | Хэрэглэгч |
| `GET, POST /wants`, `PATCH, DELETE /wants/:id`, `GET /wants/:id/matches` | Хэрэгтэй зүйлс | Хэрэглэгч |
| `POST /matches/:id/dismiss` | «Хамаагүй» | Хэрэглэгч |
| `POST /listings/:id/offers`, `GET /listings/:id/offers` | Санал тавих; эзэн жагсаалтыг харах | Хэрэглэгч |
| `GET /offers?box=in\|out`, `GET /offers/:id` | Миний саналууд | Хоёр тал |
| `POST /offers/:id/accept`, `/decline`, `/counter`, `/cancel`, `/confirm` | Саналын алхам | Хоёр тал |
| `POST /offers/:id/review` | Үнэлгээ | Хоёр тал |
| `POST /listings/:id/conversation`, `GET /conversations` | Чат эхлүүлэх, жагсаалт | Хэрэглэгч |
| `GET, POST /conversations/:id/messages`, `POST …/read` | Мессеж | Хоёр тал |
| `GET /messages/:id/image` | Хувийн зураг | Хоёр тал |
| `POST /ws-ticket` | WebSocket тасалбар | Хэрэглэгч |
| `GET /notifications`, `POST /notifications/read`, `GET, PUT /me/notification-prefs` | Мэдэгдэл | Хэрэглэгч |
| `PUT, DELETE /devices` | Push token (апп) | Хэрэглэгч |
| `POST /reports`, `GET /blocks`, `PUT, DELETE /blocks/:userId` | Гомдол, блок | Хэрэглэгч |
| `/admin/*` | Удирдлага, бүх үйлдэл `audit_logs`-д | Модератор, админ |

**`GET /listings`-ийн параметр:** `q`, `category`, `region` (аль ч түвшин), `way` = `swap,sale,offers,free`, `price_min`, `price_max`, `condition`, `attr.<key>`, `sort` = `new|price_asc|price_desc`, `cursor`. `POST /listings/nearby` үүн дээр `lat`, `lng` (эсвэл `place_id`), `radius_km`, `sort: "near"` нэмнэ.

## 9. Дэлгэцүүд

| Хаяг | Юу |
|---|---|
| `/` | Ойролцоох зар, хайлт, «Үнэгүй» ба ангиллын плитка |
| `/c/[slug]` | Ангилал, шүүлт |
| `/free` | Үнэгүй зар |
| `/item/[id]` | Зургууд, эзэн, зай, арга. Товч нь аргаас хамаарна: «Солих санал» · «Үнэ санал болгох» · «Авъя» · «Бичих» |
| `/new`, `/item/[id]/edit` | Зар оруулах, засах |
| `/wants` | Хэрэгтэй зүйлс, таарсан зар |
| `/offers`, `/offers/[id]` | Ирсэн, явуулсан санал |
| `/chat`, `/chat/[id]` | Яриа |
| `/me`, `/me/settings`, `/u/[id]` | Миний зар, байршил, мэдэгдэл; бусдын профайл |
| `/login` | Утас → код |
| `/admin/*` | Удирдлага |

Утсанд доод цэс: **Нүүр · Хэрэгтэй · + · Чат · Би**.

**Шүүлтийн мөр:** `📍 Сүхбаатар дүүрэг ▾` · `3 км ▾` · `Ангилал ▾` · `Арга ▾` · `Үнэ ▾`. Утсанд доороос гарах цонх. Шүүлт URL-д хадгалагдана (координатаас бусад), буцахад хэвээр.

**Зарын карт:** зураг, гарчиг, үнэ эсвэл «Солино» / «Үнэгүй» / «Үнэ санал болгоорой», дүүрэг, зай, хэзээ.

**UI дүрэм**
- Эхлээд 375px, дараа нь 768, 1280px. Хэвтээ гүйлт, давхцалгүй.
- Дарагдах бүх зүйл үргэлж харагдана, зөвхөн hover дээр гарч ирэхгүй.
- Дэлгэц бүрт хоосон, ачаалж байгаа, алдаатай төлөв.
- Радиуст зар байхгүй бол хоосон орхихгүй: «3 км-т алга. 10 км-ээр үзэх».
- Өнгө, фонт, булан CSS хувьсагчаар нэг газраас.
- Нэвтрээгүй хүн «Санал» дарвал нэвтрүүлээд яг тэр газарт нь буцаана.

## 10. Аюулгүй байдал, хууль

- Код: 6 оронтой, 10 минут, 5 оролдлого. IP, дугаар, өдрийн нийт тоогоор хязгаарлана (SMS-ийн зардлаас хамгаална).
- Зар, санал, мессеж, гомдол, зураг бүрт хурдны хязгаар.
- Эзэмшлийг **сервер талд**, query-ийн `WHERE` дотор шалгана. Бусдын зүйлд 404.
- Refresh cookie-той хүсэлтэд `Origin` шалгана. CORS зөвхөн өөрийн домэйн.
- Зураг: JPEG, PNG, WebP, 10 MB хүртэл; агуулгаар нь шалгана, дахин кодчилно, нэрийг сервер өгнө.
- Админд хоёр шатлалт нэвтрэлт. Модератор хувийн чатыг **зөвхөн гомдолд орсон** бол харна, энэ нь `audit_logs`-д бичигдэнэ.
- Логт утас, код, token, координат, чатын бичвэр орохгүй.
- Хориотой бараа (зэвсэг, эм, архи тамхи, ховор амьтан …), үйлчилгээний нөхцөл, нууцлалын бодлогыг хуульч баталгаажуулна.
- Гомдол, блок, агуулга хянах, апп доторх бүртгэл устгах нь App Store, Google Play-ийн шаардлага. 5-р шатаас өмнө апп нийтлэхгүй.
- Уулзахад олон нийтийн газар сонгохыг саналын дэлгэц дээр зөвлөнө.

## 11. Суулгалт, ажиллагаа (Docker-гүй)

**Хөгжүүлэлт (Windows)**
1. Node.js LTS.
2. PostgreSQL-ийг албан ёсны суулгагчаар, PostGIS-ийг **Stack Builder**-аар. 2026-12-22-нд энэ компьютерын `Program Files`-д PostgreSQL олдоогүй тул эхлээд суулгана.
3. `solie`, `solie_test` сан, эзэмшигч `solie_app` хэрэглэгч. Extension-ийг нэг удаа `postgres` хэрэглэгчээр үүсгэнэ.
4. `api`: `npm run migrate`, `npm run seed`, `npm run dev`, `npm run worker`. `web`: `npm run dev`.

**Сервер (Linux)**
- nginx + certbot; PostgreSQL + PostGIS системийн багцаар; `solie-web`, `solie-api`, `solie-worker` гурван systemd үйлчилгээ.
- PostgreSQL зөвхөн `localhost`. Процесс root биш хэрэглэгчээр.
- Шинэчлэх: git pull → `npm ci` → build → migrate → restart → `/api/v1/health` шалгах.
- Өдөр бүр `pg_dump` + зургийн хуулбар **өөр** сервер рүү. Чатын хувийн зураг нөөцөд орохгүй: хугацаандаа үнэхээр устах ёстой.
- Хяналт: `/health`, `failed` ажлын тоо, дискний зай, алдааны лог.

**Env:** `DATABASE_URL`, `JWT_SECRET`, `APP_ORIGIN`, `API_PORT`, `FILES_DIR`, `SMTP_*`, `SMS_API_URL`, `SMS_API_KEY`, `FCM_*`, `APNS_*`. Эхлэхэд нь шалгаж, дутуу бол тодорхой алдаа өгнө. `.env.example` git-д, `.env` хэзээ ч үгүй.

## 12. Бэлэн кодоос хуулах

Webmix API: `` C:\`PROJECTS\Webmix\webmix-api ``. Webmix вэб: `` C:\`PROJECTS\Webmix\webmix ``. **Зөвхөн унших.**

**Нийтлэг өөрчлөлт:** Webmix олон вебтэй тул `web_id` / `webId` / `tenant` бий. Solie-д бүгдийг хасна. `components/web_modules`, `components/access`, `components/security_schema`, `modules/artmarket`, `modules/commerce` руу заасан хамаарлыг хуулахгүй. Хүснэгт, баганын нэрийг §7-д тааруулна.

### API

| Webmix файл | Ашиглалт | Тааруулах |
|---|---|---|
| `core/errors.js`, `core/states.js`, `core/jobs.js`, `core/worker.js`, `core/mailer.js` | Суурь | `jobs` хүснэгтийн багана §7-оор |
| `core/events.js`, `core/idempotency.js` | Суурь | `web_id`, `tenant` хасах |
| `config/db.js`, `config/paths.js`, `middleware/errorHandler.js`, `middleware/rateLimit.js` | Суурь | Шинэ сан, хязгаар |
| `scripts/migrate.js` | Migration ажиллуулагч | Замыг шалгах |
| `modules/members/`: `otp.js`, `tokens.js`, `session.js`, `limits.js`, `repo.js`, `service.auth.js`, `service.session.js`, `service.delete.js`, `routes.site.js`, `machine.js` | Нэвтрэлт | `web_id`, `gate`, вебийн `settings` хасах; issuer / audience `solie` |
| `jobs/handlers/member.send_otp.js`, `member.otp_cleanup.js` | Код илгээх | Production-д утасны код илгээдэггүй: SMS-ийг шинээр холбоно |
| `modules/notifications/`: `inbox.js`, `deliver.js`, `render.js`, `preferences.js`, `routes.js`, `channels/email.js`, `push.js`, `fcm.js`, `apns.js` | Мэдэгдэл, push | Түлхүүрийг env-ээс |
| `modules/app/devices.js` | Төхөөрөмж | Вебийн хэсэг хасах |
| `components/upload_safety/`, `components/save_for_web/`, `components/upload_resize.js` | Зураг шалгах, шахах | Зөвхөн JPEG, PNG, WebP |
| `modules/serverTime/` | Серверийн цаг | |

### Вэб

| Webmix файл | Ашиглалт |
|---|---|
| `src/components/shared/DeliveryMapPicker.tsx` + `.module.css`, `src/lib/delivery.ts` (`MapPoint`, `cleanPoint`) | Газрын зураг дээр цэг сонгох (Leaflet) |
| `src/lib/serverClock.ts`, `src/lib/useServerClock.ts` | Улаанбаатарын цаг |
| `src/lib/api/memberClient.ts` | Access token санах ойд, автоматаар шинэчлэх. `webId`, `previewShop` хасах. Cookie-г Express шууд тавих тул Next-ийн session proxy хэрэггүй |
| `src/lib/appDialog.ts`, `src/components/shared/AppDialogHost.tsx` | «Тийм / Цуцлах» |
| `src/lib/appToast.ts`, `src/components/shared/AppToastHost.tsx`, `AppToast.module.css` | Богино мэдэгдэл |
| `src/components/shared/AutoGrowTextarea.tsx` | Өөрөө сунадаг талбар |
| `src/components/media_gallery/GalleryLightbox.tsx`, `useLightboxMotion.ts`, `MediaGallery.module.css` | Зураг томоор үзэх |

### Өмнөх `Barter` төсөл (`` C:\`PROJECTS\Barter ``)

Жижиг туршилт (SQLite, Express-гүй). Кодыг нь суурь болгохгүй, зөвхөн:
- `public/shared/catalog.js`: ангилал, нэмэлт талбар → `seeds/categories`.
- `public/shared/locations.js`: УБ-ын дүүрэг, хороо (тоог тулгана). Сумын жагсаалт байхгүй.
- `src/offers.js`: саналын урсгалын жишээ. `src/sms.js`: SMS gateway руу илгээх хэлбэр.

### Шинээр хийх
SMS холболт, чат, санал, хэрэгтэй зүйлс, тааруулалт, байршил ба зай, гомдол, блок, апп.

## 13. Үе шат

| # | Шат | Хийх зүйл | Дууссан гэх шалгуур |
|---|---|---|---|
| 1 | **Суурь** | Repo, `CLAUDE.md`, api + web, migration, нэвтрэлт, `openapi.yaml`, дизайны суурь | Имэйл кодоор бүртгүүлж, нэвтэрч, гарч, бүртгэлээ устгана. Вэб, «апп» маягийн (cookie-гүй) нэвтрэлт хоёулаа тесттэй |
| 2 | **Зар, хайлт, хэрэгтэй зүйлс** | Ангилал, аймаг / сум / дүүрэг, зураг, 4 арга, км хайлт, wants, тааруулалт, сайт доторх мэдэгдэл | Б-гийн хүссэн зүйлийг А оруулахад Б-д мэдэгдэл; «3 км» зөв шүүнэ; координат ямар ч хариунд гарахгүй; 100 000 туршилтын зар дээр N-01 хэмжигдсэн |
| 3 | **Санал ба чат** | Солих, үнийн санал, үнэгүй хүсэлт, WebSocket, чатын зураг, 30 хоногийн устгал | Гурван төрлийн санал эхнээс дуустал; зэрэг хоёр зөвшөөрөлтөд нэг нь л амжилттай |
| 4 | **Апп ба push** | Expo, push, чимээгүй цаг, багцлал | Зар ормогц жинхэнэ iPhone, Android дээр мэдэгдэл |
| 5 | **Итгэлцэл** | Үнэлгээ, гомдол, блок, админ, нөхцөл | Гомдол шийдэгдэнэ; блок чат, санал, хайлт, тааруулалтад үйлчилнэ |
| 6 | **Туршилт** | Нэг дүүрэг, нэг ангилал, ачааллын тест | Жинхэнэ солилцоо хийгдэж, §2.2-ын зорилт хэмжигдсэн |
| 7 | **Орлого** | Зар онцлох, орчны бизнесийн сурталчилгаа, QPay, И-баримт | Туршилтын төлбөр амжилттай |

4, 5-р шатны дарааллыг сольж болно. Вэбийг олон нийтэд нээхээс өмнө 5-р шат, апп нийтлэхээс өмнө 4, 5 хоёулаа дууссан байна.

**2026-12-22 шийдвэр (хэрэглэгч):** 4-р шат (апп, push) хойшилно. Дараалал: 5 → 6 → 7, бүгд вэбээр. Мэдэгдэл апп гартал сайт дотор + имэйлээр.

**2026-12-22, 6-р шатны хэмжилт (хөгжүүлэлтийн компьютер, 100 000 туршилтын зар):** N-01 p95 43 мс · N-02 p95 6 мс (1 000 холболттой үед) · N-03 0.8–2 с · N-04 1 000/1 000 · N-06 `backup.js` + `--verify` · N-07 17 хуудас × 375/768/1280 · N-08 бүх өнгөний хос ≥ 4.5:1 · N-09 sitemap, robots, OG. Үйлдвэрийн сервер дээр дахин хэмжинэ; N-05 (ажиллагаа) серверийн хяналтаар. «Жинхэнэ солилцоо» нь нээлтийн дараа `/admin` → Тойм → Туршилтын үзүүлэлтээр.

**Тест:** API: `node --test` (дүрэм, эрх, зэрэг хүсэлт); вэб: Vitest; гол урсгал: Playwright.

**Хэмжих:** идэвхтэй зар, таарлын тоо, санал → солилцооны хувь, аргаар нь (солих / үнэ / үнэгүй), alert нээсэн хувь, гомдлын хувь.

## 14. Эрсдэл

| Эрсдэл | Арга |
|---|---|
| Хоосон сайт | Нэг дүүрэг, нэг ангиллаас эхэлнэ. «Үнэгүй» хэсэг хүн татна |
| Бартер таарахгүй | Зөрүү мөнгө, үнийн санал, зарах сонголт |
| «Үнэгүй»-гээс авч дахин зарах | Өдрийн хүсэлтийн дээд тоо, эзэн профайл хараад сонгоно |
| Хэт бага үнийн санал | Зарын үнийн 30%-аас доош бол илгээхийн өмнө анхааруулна |
| Хэт олон alert | Багцлал, өдрийн дээд тоо, «Хамаагүй» |
| Луйвар | Утасны баталгаажуулалт, үнэлгээ, гомдол, уулзах зөвлөмж |
| SMS-ийн зардал | Хязгаар, урт хугацааны session |

## 15. Нээлттэй шийдвэр

| Асуулт | Түр утга |
|---|---|
| Чатын зураг хадгалах хугацаа | 30 хоног |
| Үл хөдлөх, амьтан, эрүүл мэндийн хэрэгсэл | Унтраалттай |
| Үнийн саналын дүн бусдад харагдах уу | Үгүй, зөвхөн эзэнд |
| SMS үйлчилгээ үзүүлэгч | Байхгүй, имэйл кодоор хөгжүүлнэ |
| Эхлэх дүүрэг, ангилал | **2026-12-22 (хэрэглэгч):** Улаанбаатар хот бүхэлдээ (9 дүүрэг), ангиллаар хязгаарлахгүй. `PILOT_REGION_CODES`, `PILOT_CATEGORY_SLUGS` тохиргоогоор |
| Брэндийн өнгө, лого | 2026-12-23 (хэрэглэгч): **#C8FE00** шар ногоон, дээр нь хар бичиг; цагаан дэвсгэр дээрх бичигт бараан ногоон `#4A6500`. Хавтгай загвар: уусалт, сүүдэргүй. Лого «Solie.mn», налуу. `web/src/app/globals.css` дотор нэг газар |
| Газрын зургийн дүрслэл | OpenStreetMap; ачаалал өсвөл төлбөртэй үйлчилгээ |
| iPhone-ы HEIC зураг | 2-р шатанд шалгаж шийднэ |

**Хэрэглэгчийн хийх зүйл**
- [ ] Домэйн (`solie.mn` 2026-12-22-нд DNS-д бүртгэлгүй харагдсан; бүртгэгчээс баталгаажуулах)
- [ ] Барааны тэмдгийн шалгалт
- [ ] SMS гэрээ
- [ ] Сервер
- [ ] Apple, Google хөгжүүлэгчийн бүртгэл
- [ ] Хуульч, гомдол хянах хүн

## 16. Эхлэх

VS Code дээр `` C:\`PROJECTS\Solie.mn `` хавтсыг нээгээд Claude-д:

> «Solie.mn PLAN.md»-г бүтнээр нь унш. §0-ийн дүрмийг CLAUDE.md-д товчлон бич. Дараа нь 1-р шатыг эхлүүл. Webmix, Barter хавтаснаас зөвхөн уншиж хуул, тэнд юу ч бүү өөрчил.
