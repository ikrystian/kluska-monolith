"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __asyncValues = (this && this.__asyncValues) || function (o) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var m = o[Symbol.asyncIterator], i;
    return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function () { return this; }, i);
    function verb(n) { i[n] = o[n] && function (v) { return new Promise(function (resolve, reject) { v = o[n](v), settle(resolve, reject, v.done, v.value); }); }; }
    function settle(resolve, reject, d, v) { Promise.resolve(v).then(function(v) { resolve({ value: v, done: d }); }, reject); }
};
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * Czyści HTML artykułów zapisanych, zanim model Article zaczął to robić sam.
 *
 *   npx tsx scripts/sanitize-articles.ts --dry-run   pokazuje, co by zniknęło
 *   npx tsx scripts/sanitize-articles.ts             zapisuje oczyszczoną treść
 */
var dotenv_1 = require("dotenv");
var mongoose_1 = require("mongoose");
var sanitize_article_1 = require("../src/lib/sanitize-article");
dotenv_1.default.config({ quiet: true });
var dryRun = process.argv.includes('--dry-run');
/** Znaczniki i atrybuty z liczbą wystąpień — sam zapis encji czy odstępów nie jest istotną różnicą. */
function inventory(html) {
    var found = new Map();
    var add = function (key) { var _a; return found.set(key, ((_a = found.get(key)) !== null && _a !== void 0 ? _a : 0) + 1); };
    for (var _i = 0, _a = html.matchAll(/<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi); _i < _a.length; _i++) {
        var _b = _a[_i], tag = _b[1], attributes = _b[2];
        add("<".concat(tag.toLowerCase(), ">"));
        for (var _c = 0, _d = attributes.matchAll(/([\w:-]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/g); _c < _d.length; _c++) {
            var _e = _d[_c], name_1 = _e[1];
            add("".concat(tag.toLowerCase(), "[").concat(name_1.toLowerCase(), "]"));
        }
        for (var _f = 0, _g = attributes.matchAll(/style\s*=\s*(["'])(.*?)\1/gi); _f < _g.length; _f++) {
            var _h = _g[_f], style = _h[2];
            for (var _j = 0, _k = style.split(';'); _j < _k.length; _j++) {
                var rule = _k[_j];
                if (rule.includes(':'))
                    add("style ".concat(rule.split(':')[0].trim().toLowerCase()));
            }
        }
    }
    return found;
}
function main() {
    var _a, e_1, _b, _c;
    var _d;
    return __awaiter(this, void 0, void 0, function () {
        var uri, articles, changed, total, _loop_1, _e, _f, _g, e_1_1;
        return __generator(this, function (_h) {
            switch (_h.label) {
                case 0:
                    uri = process.env.MONGO_DB_URI;
                    if (!uri)
                        throw new Error('Brak MONGO_DB_URI.');
                    return [4 /*yield*/, mongoose_1.default.connect(uri)];
                case 1:
                    _h.sent();
                    console.log("Baza: ".concat(mongoose_1.default.connection.host, "/").concat(mongoose_1.default.connection.name).concat(dryRun ? ' (tylko podgląd)' : ''));
                    articles = mongoose_1.default.connection.collection('articles');
                    changed = 0;
                    total = 0;
                    _h.label = 2;
                case 2:
                    _h.trys.push([2, 8, 9, 14]);
                    _loop_1 = function () {
                        var article, before, after, kept, removed;
                        return __generator(this, function (_j) {
                            switch (_j.label) {
                                case 0:
                                    _c = _g.value;
                                    _e = false;
                                    article = _c;
                                    total += 1;
                                    before = String((_d = article.content) !== null && _d !== void 0 ? _d : '');
                                    after = (0, sanitize_article_1.sanitizeArticleHtml)(before);
                                    if (after === before)
                                        return [2 /*return*/, "continue"];
                                    kept = inventory(after);
                                    removed = __spreadArray([], inventory(before), true).filter(function (_a) {
                                        var _b;
                                        var key = _a[0], count = _a[1];
                                        return ((_b = kept.get(key)) !== null && _b !== void 0 ? _b : 0) < count;
                                    });
                                    if (removed.length > 0) {
                                        changed += 1;
                                        console.log("- ".concat(article.title, " (").concat(article._id, "): ").concat(removed.map(function (_a) {
                                            var _b;
                                            var key = _a[0], count = _a[1];
                                            return "".concat(key, " \u00D7").concat(count - ((_b = kept.get(key)) !== null && _b !== void 0 ? _b : 0));
                                        }).join(', ')));
                                    }
                                    if (!!dryRun) return [3 /*break*/, 2];
                                    return [4 /*yield*/, articles.updateOne({ _id: article._id, content: article.content }, { $set: { content: after } })];
                                case 1:
                                    _j.sent();
                                    _j.label = 2;
                                case 2: return [2 /*return*/];
                            }
                        });
                    };
                    _e = true, _f = __asyncValues(articles.find({}, { projection: { title: 1, content: 1 } }));
                    _h.label = 3;
                case 3: return [4 /*yield*/, _f.next()];
                case 4:
                    if (!(_g = _h.sent(), _a = _g.done, !_a)) return [3 /*break*/, 7];
                    return [5 /*yield**/, _loop_1()];
                case 5:
                    _h.sent();
                    _h.label = 6;
                case 6:
                    _e = true;
                    return [3 /*break*/, 3];
                case 7: return [3 /*break*/, 14];
                case 8:
                    e_1_1 = _h.sent();
                    e_1 = { error: e_1_1 };
                    return [3 /*break*/, 14];
                case 9:
                    _h.trys.push([9, , 12, 13]);
                    if (!(!_e && !_a && (_b = _f.return))) return [3 /*break*/, 11];
                    return [4 /*yield*/, _b.call(_f)];
                case 10:
                    _h.sent();
                    _h.label = 11;
                case 11: return [3 /*break*/, 13];
                case 12:
                    if (e_1) throw e_1.error;
                    return [7 /*endfinally*/];
                case 13: return [7 /*endfinally*/];
                case 14:
                    console.log("Artyku\u0142y: ".concat(total, ", z usuni\u0119tymi elementami: ").concat(changed, "."));
                    return [4 /*yield*/, mongoose_1.default.disconnect()];
                case 15:
                    _h.sent();
                    return [2 /*return*/];
            }
        });
    });
}
main().catch(function (error) {
    console.error(error);
    process.exit(1);
});
