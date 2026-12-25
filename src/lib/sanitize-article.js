"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeArticleHtml = void 0;
var sanitize_html_1 = require("sanitize-html");
/**
 * Article bodies are written as raw HTML (the editor has an HTML tab, and
 * automations post it too) and rendered as is for every reader, so anything
 * able to run a script is removed before the article is stored.
 */
var COLOR = [/^#[0-9a-f]{3,8}$/i, /^(rgb|hsl)a?\([\d\s.,%/]+\)$/i, /^[a-z]+$/i];
var LENGTH = [/^(auto|0|-?\d+(\.\d+)?(px|em|rem|%))(\s+(auto|0|-?\d+(\.\d+)?(px|em|rem|%))){0,3}$/i];
var OPTIONS = {
    allowedTags: [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span', 'section', 'article', 'header', 'footer', 'aside', 'br', 'hr',
        'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'ins', 'mark', 'small', 'sub', 'sup', 'font', 'abbr', 'cite', 'q',
        'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'code', 'kbd',
        'a', 'img', 'figure', 'figcaption', 'picture', 'source', 'video', 'audio', 'iframe', 'details', 'summary',
        'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    ],
    allowedAttributes: {
        '*': ['class', 'id', 'style', 'title', 'align', 'dir', 'lang', 'role', 'aria-*'],
        a: ['href', 'name', 'target', 'rel'],
        img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading'],
        source: ['src', 'srcset', 'type', 'media', 'sizes'],
        video: ['src', 'poster', 'controls', 'width', 'height', 'loop', 'muted', 'playsinline', 'preload'],
        audio: ['src', 'controls', 'loop', 'preload'],
        iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy'],
        font: ['color', 'size'],
        details: ['open'],
        ol: ['start', 'type', 'reversed'],
        li: ['value'],
        td: ['colspan', 'rowspan'],
        th: ['colspan', 'rowspan', 'scope'],
        col: ['span', 'width'],
        colgroup: ['span'],
        table: ['border', 'cellpadding', 'cellspacing', 'width'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com', 'open.spotify.com'],
    // Layout tricks (position, z-index, url()) stay out: they could cover the app with a fake screen.
    allowedStyles: {
        '*': {
            color: COLOR,
            'background-color': COLOR,
            background: COLOR,
            'border-color': COLOR,
            border: [/^[\w\s#.,()%]+$/],
            'border-left': [/^[\w\s#.,()%]+$/],
            'border-bottom': [/^[\w\s#.,()%]+$/],
            'border-top': [/^[\w\s#.,()%]+$/],
            'border-collapse': [/^\w+$/],
            'border-radius': LENGTH,
            'text-align': [/^(left|right|center|justify|start|end)$/],
            'text-decoration': [/^[\w\s-]+$/],
            'font-weight': [/^(\d{3}|bold|bolder|normal|lighter)$/],
            'font-style': [/^(italic|normal|oblique)$/],
            'font-size': [/^\d+(\.\d+)?(px|em|rem|%|pt)$/, /^(x{0,2}-)?(small|large)$/, /^(medium|smaller|larger)$/],
            'line-height': [/^\d+(\.\d+)?(px|em|rem|%)?$/],
            'list-style-type': [/^[\w-]+$/],
            display: [/^(block|inline|inline-block|flex|grid|table)$/],
            gap: LENGTH,
            width: LENGTH,
            'max-width': LENGTH,
            height: LENGTH,
            'max-height': LENGTH,
            margin: LENGTH, 'margin-top': LENGTH, 'margin-bottom': LENGTH, 'margin-left': LENGTH, 'margin-right': LENGTH,
            padding: LENGTH, 'padding-top': LENGTH, 'padding-bottom': LENGTH, 'padding-left': LENGTH, 'padding-right': LENGTH,
        },
    },
    transformTags: {
        a: function (tagName, attribs) { return ({
            tagName: tagName,
            attribs: attribs.target === '_blank' ? __assign(__assign({}, attribs), { rel: 'noopener noreferrer' }) : attribs,
        }); },
    },
};
function sanitizeArticleHtml(html) {
    return (0, sanitize_html_1.default)(html, OPTIONS);
}
exports.sanitizeArticleHtml = sanitizeArticleHtml;
