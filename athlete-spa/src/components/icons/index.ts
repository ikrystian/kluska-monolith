/** Every icon of the app, drawn for it. See `create-icon.tsx` for the style. */
export type { AppIcon, IconProps } from './create-icon';
import { block, box, createIcon, dot, line, soft, softBlock, softLine, solid } from './create-icon';

/* Shapes shared by several icons */

const HEART =
  'M12 21.2c-.6 0-1.2-.2-1.7-.6C5.5 16.8 2 13.5 2 9.2A5.7 5.7 0 0 1 7.7 3.5c1.7 0 3.2.8 4.3 2 1.1-1.2 2.6-2 4.3-2A5.7 5.7 0 0 1 22 9.2c0 4.3-3.5 7.6-8.3 11.4-.5.4-1.1.6-1.7.6z';
const BUBBLE =
  'M7 3h10a5 5 0 0 1 5 5v5.5a5 5 0 0 1-5 5h-4.3l-4.7 3.6A1.25 1.25 0 0 1 6 21.1v-2.7a5 5 0 0 1-4-4.9V8a5 5 0 0 1 5-5z';
const ROUND_BUBBLE =
  'M12 2.5c5.6 0 10 4 10 9.2s-4.4 9.2-10 9.2c-1.3 0-2.5-.2-3.6-.6l-3.9 1.5a1.2 1.2 0 0 1-1.6-1.4l.8-3.3A8.8 8.8 0 0 1 2 11.7c0-5.2 4.4-9.2 10-9.2z';
const PAGE =
  'M8.5 2H13v4.5a3.5 3.5 0 0 0 3.5 3.5H20v7.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 17.5v-11A4.5 4.5 0 0 1 8.5 2z';
const FOLD =
  'M15 2.7 19.4 8h-2.9A1.5 1.5 0 0 1 15 6.5z';
const PERSON =
  'M9.5 14C5 14 2 16.5 2 19.4c0 1.5 1 2.4 2.4 2.4h10.2c1.4 0 2.4-.9 2.4-2.4C17 16.5 14 14 9.5 14z';
const BELL =
  'M12 2a7 7 0 0 0-7 7v3.4l-1.7 2.8a1.6 1.6 0 0 0 1.4 2.4h14.6a1.6 1.6 0 0 0 1.4-2.4L19 12.4V9a7 7 0 0 0-7-7z';
const PIN =
  'M12 1.8a8 8 0 0 0-8 8c0 5 4.3 9 6.8 11.5a1.7 1.7 0 0 0 2.4 0C15.7 18.8 20 14.8 20 9.8a8 8 0 0 0-8-8z';
const CLOUD =
  'M7 19.5a5 5 0 0 1-.8-9.9 6.3 6.3 0 0 1 12-.6A5.3 5.3 0 0 1 17 19.5z';
const CAMERA =
  'M8.2 5.2 9 4a2.2 2.2 0 0 1 1.8-1h2.4A2.2 2.2 0 0 1 15 4l.8 1.2c.2.3.5.5.9.5h.8a4.5 4.5 0 0 1 4.5 4.5v6.3a4.5 4.5 0 0 1-4.5 4.5h-11A4.5 4.5 0 0 1 2 16.5v-6.3a4.5 4.5 0 0 1 4.5-4.5h.8c.4 0 .7-.2.9-.5z';
const SHIELD =
  'M12 1.8l7.2 2.7a2 2 0 0 1 1.3 1.9V11c0 5-3.4 9.4-8.5 11.2C6.9 20.4 3.5 16 3.5 11V6.4a2 2 0 0 1 1.3-1.9z';
const EYE =
  'M1.8 12.9a2 2 0 0 1 0-1.8C3.7 7.3 7.6 4.5 12 4.5s8.3 2.8 10.2 6.6a2 2 0 0 1 0 1.8c-1.9 3.8-5.8 6.6-10.2 6.6S3.7 16.7 1.8 12.9z';
const SHEET =
  'M8.5 4h7A4.5 4.5 0 0 1 20 8.5v9a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 17.5v-9A4.5 4.5 0 0 1 8.5 4z';
const SPEAKER =
  'M4 9.5h3L11.5 6v12L7 14.5H4z';
const CAL_TOP =
  'M3 9.5V9a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v.5z';
const STAR =
  'M12 3.3l2.7 5.5 6 .9-4.4 4.2 1.1 6L12 17l-5.4 2.9 1.1-6L3.3 9.7l6-.9z';
const SLASH =
  'M3.5 3.5l17 17';
const CORNERS =
  'M3 8V6.5A3.5 3.5 0 0 1 6.5 3H8M16 3h1.5A3.5 3.5 0 0 1 21 6.5V8M21 16v1.5a3.5 3.5 0 0 1-3.5 3.5H16M8 21H6.5A3.5 3.5 0 0 1 3 17.5V16';
const HILLS =
  'M2.5 17l4.3-3.8a2 2 0 0 1 2.6 0l1.6 1.4 3.6-3.8a2 2 0 0 1 2.9 0l4 4.2v.5a5.5 5.5 0 0 1-5.5 5.5H8A5.5 5.5 0 0 1 2.5 17z';

/* Arrows and controls */
export const ArrowRight = /* @__PURE__ */ createIcon('ArrowRight', line('M4 12h9'), block('M13.5 7v10l6-5z'));
export const ArrowLeft = /* @__PURE__ */ createIcon('ArrowLeft', line('M20 12h-9'), block('M10.5 7v10l-6-5z'));
export const ArrowUp = /* @__PURE__ */ createIcon('ArrowUp', line('M12 20v-9'), block('M7 10.5h10l-5-6z'));
export const ArrowDown = /* @__PURE__ */ createIcon('ArrowDown', line('M12 4v9'), block('M7 13.5h10l-5 6z'));
export const ArrowUpRight = /* @__PURE__ */ createIcon('ArrowUpRight', line('M6 18l7-7'), block('M9.5 6H18v8.5z'));
export const ArrowDownRight = /* @__PURE__ */ createIcon('ArrowDownRight', line('M6 6l7 7'), block('M18 9.5V18H9.5z'));
export const ArrowUpDown = /* @__PURE__ */ createIcon(
  'ArrowUpDown',
  line('M7 20v-9'),
  block('M3.7 9.5h6.6L7 5z'),
  line('M17 4v9'),
  block('M13.7 14.5h6.6L17 19z'),
);
export const ArrowDownUp = /* @__PURE__ */ createIcon(
  'ArrowDownUp',
  line('M7 4v9'),
  block('M3.7 14.5h6.6L7 19z'),
  line('M17 20v-9'),
  block('M13.7 9.5h6.6L17 5z'),
);
export const MoveHorizontal = /* @__PURE__ */ createIcon('MoveHorizontal', line('M8 12h8'), block('M7 8.5v7L3 12z'), block('M17 8.5v7l4-3.5z'));
export const MoveRight = /* @__PURE__ */ createIcon('MoveRight', line('M3 12h11'), block('M15.5 8.5v7L20 12z'));
export const ChevronDown = /* @__PURE__ */ createIcon('ChevronDown', line('M5.5 9l6.5 6.5L18.5 9', 2.5));
export const ChevronUp = /* @__PURE__ */ createIcon('ChevronUp', line('M5.5 15l6.5-6.5 6.5 6.5', 2.5));
export const ChevronLeft = /* @__PURE__ */ createIcon('ChevronLeft', line('M15 5.5L8.5 12l6.5 6.5', 2.5));
export const ChevronRight = /* @__PURE__ */ createIcon('ChevronRight', line('M9 5.5l6.5 6.5L9 18.5', 2.5));
export const ChevronsLeftRight = /* @__PURE__ */ createIcon('ChevronsLeftRight', line('M8 7l-5 5 5 5M16 7l5 5-5 5', 2.5));
export const Check = /* @__PURE__ */ createIcon('Check', line('M4.5 12.8l5 5L19.8 7', 2.75));
export const CheckCheck = /* @__PURE__ */ createIcon('CheckCheck', line('M2 12.8l4.5 4.5L15 7.5M12.5 16.8l.5.5L22 7.5', 2.5));
export const X = /* @__PURE__ */ createIcon('X', line('M6 6l12 12M18 6L6 18', 2.75));
export const Plus = /* @__PURE__ */ createIcon('Plus', line('M12 4.5v15M4.5 12h15', 2.75));
export const Minus = /* @__PURE__ */ createIcon('Minus', line('M4.5 12h15', 2.75));
export const Circle = /* @__PURE__ */ createIcon('Circle', soft(dot(12, 12, 10)), line(dot(12, 12, 9), 2));
export const CircleDashed = /* @__PURE__ */ createIcon(
  'CircleDashed',
  line('M9.7 3.3a9 9 0 0 1 4.6 0M18.4 5.6a9 9 0 0 1 2.3 4M20.7 14.4a9 9 0 0 1-2.3 4M14.3 20.7a9 9 0 0 1-4.6 0M5.6 18.4a9 9 0 0 1-2.3-4M3.3 9.6a9 9 0 0 1 2.3-4'),
);
export const CircleDot = /* @__PURE__ */ createIcon('CircleDot', soft(dot(12, 12, 10)), solid(dot(12, 12, 4)));
export const CheckCircle2 = /* @__PURE__ */ createIcon('CheckCircle2', soft(dot(12, 12, 10)), line('M7.3 12.5l3.2 3.2 6.2-6.7'));
export const CircleX = /* @__PURE__ */ createIcon('CircleX', soft(dot(12, 12, 10)), line('M8.7 8.7l6.6 6.6M15.3 8.7l-6.6 6.6'));
export const XCircle = CircleX;
export const PlusCircle = /* @__PURE__ */ createIcon('PlusCircle', soft(dot(12, 12, 10)), line('M12 7.5v9M7.5 12h9'));
export const PlayCircle = /* @__PURE__ */ createIcon('PlayCircle', soft(dot(12, 12, 10)), block('M10.5 8.8v6.4l5-3.2z'));
export const AlertCircle = /* @__PURE__ */ createIcon('AlertCircle', soft(dot(12, 12, 10)), line('M12 6.8v5.7', 2.5), solid(dot(12, 16.7, 1.5)));
export const Info = /* @__PURE__ */ createIcon('Info', soft(dot(12, 12, 10)), solid(dot(12, 7.3, 1.5)), line('M12 11.5v5.7', 2.5));
export const TriangleAlert = /* @__PURE__ */ createIcon('TriangleAlert', softBlock('M12 4L3 19.5h18z'), line('M12 9.5v4'), solid(dot(12, 17, 1.4)));
export const AlertTriangle = TriangleAlert;
export const SquareCheck = /* @__PURE__ */ createIcon('SquareCheck', soft(box(3, 3, 18, 18, 6)), line('M7.3 12.5l3.2 3.2 6.2-6.7'));
export const CheckSquare = SquareCheck;
export const SquarePlus = /* @__PURE__ */ createIcon('SquarePlus', soft(box(3, 3, 18, 18, 6)), line('M12 7.5v9M7.5 12h9'));
export const Square = /* @__PURE__ */ createIcon('Square', solid(box(4, 4, 16, 16, 4.5)));
export const Loader2 = /* @__PURE__ */ createIcon('Loader2', softLine(dot(12, 12, 8.5)), line('M12 3.5a8.5 8.5 0 0 1 8.5 8.5', 2.5));
export const LoaderCircle = Loader2;
export const Menu = /* @__PURE__ */ createIcon('Menu', line('M4 6.5h16M4 12h10.5M4 17.5h16', 2.5));
export const MoreHorizontal = /* @__PURE__ */ createIcon('MoreHorizontal', solid(dot(5, 12, 2) + dot(12, 12, 2) + dot(19, 12, 2)));
export const MoreVertical = /* @__PURE__ */ createIcon('MoreVertical', solid(dot(12, 5, 2) + dot(12, 12, 2) + dot(12, 19, 2)));
export const GripVertical = /* @__PURE__ */ createIcon(
  'GripVertical',
  solid(dot(8.5, 5.5, 1.7) + dot(15.5, 5.5, 1.7) + dot(8.5, 12, 1.7) + dot(15.5, 12, 1.7) + dot(8.5, 18.5, 1.7) + dot(15.5, 18.5, 1.7)),
);
export const SlidersHorizontal = /* @__PURE__ */ createIcon(
  'SlidersHorizontal',
  softLine('M3 7h18M3 17h18'),
  solid(dot(15.5, 7, 3.5)),
  solid(dot(8.5, 17, 3.5)),
);
export const Settings2 = /* @__PURE__ */ createIcon(
  'Settings2',
  softLine('M5 3v18M12 3v18M19 3v18'),
  solid(dot(5, 15.5, 2.9)),
  solid(dot(12, 7.5, 2.9)),
  solid(dot(19, 14, 2.9)),
);
export const Settings = /* @__PURE__ */ createIcon(
  'Settings',
  softLine('M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7', 3.5),
  solid(dot(12, 12, 6.8) + dot(12, 12, 2.7)),
);
export const Undo2 = /* @__PURE__ */ createIcon('Undo2', block('M8.5 5v8L4 9z'), line('M9 9h5.5a5 5 0 0 1 0 10H9'));
export const Redo2 = /* @__PURE__ */ createIcon('Redo2', block('M15.5 5v8L20 9z'), line('M15 9H9.5a5 5 0 0 0 0 10H15'));
export const RotateCcw = /* @__PURE__ */ createIcon('RotateCcw', block('M4 3.8v5.5h5.5z'), line('M6.8 6.9a8 8 0 1 1-2.5 7.1'));
export const RefreshCw = /* @__PURE__ */ createIcon(
  'RefreshCw',
  line('M4.2 10.5A8 8 0 0 1 17 5.8'),
  block('M19.7 3.3v5.4h-5.4z'),
  line('M19.8 13.5A8 8 0 0 1 7 18.2'),
  block('M4.3 20.7v-5.4h5.4z'),
);
export const Repeat = /* @__PURE__ */ createIcon(
  'Repeat',
  line('M4 11.5V10a4 4 0 0 1 4-4h7'),
  block('M15.5 3v6L20 6z'),
  line('M20 12.5V14a4 4 0 0 1-4 4H9'),
  block('M8.5 15v6L4 18z'),
);
export const Search = /* @__PURE__ */ createIcon('Search', soft(dot(10.5, 10.5, 7)), line(dot(10.5, 10.5, 7)), line('M16 16l4.5 4.5', 3));
export const SearchX = /* @__PURE__ */ createIcon(
  'SearchX',
  soft(dot(10.5, 10.5, 7)),
  line(dot(10.5, 10.5, 7)),
  line('M16 16l4.5 4.5', 3),
  line('M8.5 8.5l4 4M12.5 8.5l-4 4', 2),
);
export const ZoomIn = /* @__PURE__ */ createIcon(
  'ZoomIn',
  soft(dot(10.5, 10.5, 7)),
  line(dot(10.5, 10.5, 7)),
  line('M16 16l4.5 4.5', 3),
  line('M10.5 7.7v5.6M7.7 10.5h5.6', 2),
);
export const Download = /* @__PURE__ */ createIcon(
  'Download',
  line('M12 3v8'),
  block('M7.5 11.5h9L12 16.5z'),
  softLine('M4 17v.5A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5V17'),
);
export const Upload = /* @__PURE__ */ createIcon(
  'Upload',
  line('M12 16V9'),
  block('M7.5 8.5h9L12 3.5z'),
  softLine('M4 17v.5A3.5 3.5 0 0 0 7.5 21h9a3.5 3.5 0 0 0 3.5-3.5V17'),
);
export const ExternalLink = /* @__PURE__ */ createIcon(
  'ExternalLink',
  soft(box(2.5, 6, 15.5, 15.5, 5)),
  line('M10 14l7-7'),
  block('M14.5 4H20v5.5z'),
);
export const LogOut = /* @__PURE__ */ createIcon('LogOut', soft(box(3, 2.5, 11, 19, 4.5)), line('M9 12h7'), block('M17 8.5v7l4-3.5z'));
export const Link = /* @__PURE__ */ createIcon(
  'Link',
  line('M9.5 7.5H7a4.5 4.5 0 0 0 0 9h2.5M14.5 7.5H17a4.5 4.5 0 0 1 0 9h-2.5'),
  softLine('M8.5 12h7'),
);
export const Link2 = Link;
export const Unlink2 = /* @__PURE__ */ createIcon(
  'Unlink2',
  line('M9 7.5H7a4.5 4.5 0 0 0 0 9h2M15 7.5h2a4.5 4.5 0 0 1 0 9h-2'),
  softLine('M12 3.5v4M12 16.5v4'),
);

/* Layout */
export const LayoutDashboard = /* @__PURE__ */ createIcon(
  'LayoutDashboard',
  solid(box(3, 3, 8, 10.5, 3)),
  soft(box(13, 3, 8, 6, 2.5)),
  solid(box(13, 11, 8, 10, 3)),
  soft(box(3, 15.5, 8, 5.5, 2.5)),
);
export const LayoutGrid = /* @__PURE__ */ createIcon(
  'LayoutGrid',
  solid(box(3, 3, 8, 8, 3)),
  soft(box(13, 3, 8, 8, 3)),
  soft(box(3, 13, 8, 8, 3)),
  solid(box(13, 13, 8, 8, 3)),
);
export const LayoutList = /* @__PURE__ */ createIcon(
  'LayoutList',
  solid(box(3, 3.5, 7.5, 7.5, 2.5)),
  soft(box(3, 13, 7.5, 7.5, 2.5)),
  line('M14 7.25h6.5M14 16.75h6.5'),
);
export const LayoutPanelTop = /* @__PURE__ */ createIcon(
  'LayoutPanelTop',
  solid(box(3, 3, 18, 7, 3)),
  soft(box(3, 12, 8, 9, 3)),
  soft(box(13, 12, 8, 9, 3)),
);
export const GalleryHorizontal = /* @__PURE__ */ createIcon(
  'GalleryHorizontal',
  soft(box(1, 6.5, 4, 11, 2)),
  solid(box(7, 4, 10, 16, 3.5)),
  soft(box(19, 6.5, 4, 11, 2)),
);
export const Rows3 = /* @__PURE__ */ createIcon('Rows3', soft(box(3, 3, 18, 5, 2)), solid(box(3, 9.5, 18, 5, 2)), soft(box(3, 16, 18, 5, 2)));
export const Columns3 = /* @__PURE__ */ createIcon('Columns3', soft(box(3, 3, 5, 18, 2)), solid(box(9.5, 3, 5, 18, 2)), soft(box(16, 3, 5, 18, 2)));
export const List = /* @__PURE__ */ createIcon(
  'List',
  solid(dot(4.5, 6, 1.7) + dot(4.5, 12, 1.7) + dot(4.5, 18, 1.7)),
  softLine('M10 6h10.5M10 12h10.5M10 18h7'),
);
export const ListOrdered = /* @__PURE__ */ createIcon(
  'ListOrdered',
  line('M3.3 5L5 4v5.5', 2),
  line('M3.2 15.8c.4-2 3.3-1.7 3.1.2-.1 1.3-3.1 2.7-3.1 4h3.3', 2),
  softLine('M11 6.75h9.5M11 17.5h9.5'),
);

/* Messages */
export const MessageSquare = /* @__PURE__ */ createIcon(
  'MessageSquare',
  soft(BUBBLE),
  solid(dot(7.5, 10.7, 1.5) + dot(12, 10.7, 1.5) + dot(16.5, 10.7, 1.5)),
);
export const MessageSquareText = /* @__PURE__ */ createIcon('MessageSquareText', soft(BUBBLE), line('M7 8.5h10M7 13h6'));
export const MessageSquarePlus = /* @__PURE__ */ createIcon('MessageSquarePlus', soft(BUBBLE), line('M12 7v7.5M8.25 10.75h7.5'));
export const MessageSquareOff = /* @__PURE__ */ createIcon('MessageSquareOff', soft(BUBBLE), line(SLASH));
export const MessageCircle = /* @__PURE__ */ createIcon(
  'MessageCircle',
  soft(ROUND_BUBBLE),
  solid(dot(7.7, 11.7, 1.5) + dot(12, 11.7, 1.5) + dot(16.3, 11.7, 1.5)),
);
export const Send = /* @__PURE__ */ createIcon('Send', softBlock('M20.5 3.5L3.5 10l7 3.5z'), block('M20.5 3.5L10.5 13.5l3.5 7z'));
export const Mail = /* @__PURE__ */ createIcon('Mail', soft(box(2, 4, 20, 16, 5)), line('M6 8.8l4.8 3.6a2 2 0 0 0 2.4 0L18 8.8'));
export const MailCheck = /* @__PURE__ */ createIcon(
  'MailCheck',
  soft(box(2, 2.5, 20, 15, 5)),
  line('M6 7l4.8 3.6a2 2 0 0 0 2.4 0L18 7'),
  line('M14 18.8l2.5 2.5 5-5.3'),
);
export const AtSign = /* @__PURE__ */ createIcon(
  'AtSign',
  soft(dot(12, 12, 4)),
  line(dot(12, 12, 4)),
  line('M16 8v5.2a2.6 2.6 0 0 0 5.2 0V12A9.2 9.2 0 1 0 17 19.7'),
);
export const Bell = /* @__PURE__ */ createIcon('Bell', solid(BELL), soft('M8.3 19.3h7.4a3.8 3.2 0 0 1-7.4 0z'));
export const BellOff = /* @__PURE__ */ createIcon('BellOff', soft(BELL), solid('M8.3 19.3h7.4a3.8 3.2 0 0 1-7.4 0z'), line(SLASH));
export const Phone = /* @__PURE__ */ createIcon(
  'Phone',
  block('M6 4h2.2l1.7 4.3-2.1 1.7a12 12 0 0 0 6.2 6.2l1.7-2.1 4.3 1.7V18a2.2 2.2 0 0 1-2.4 2.2C10.6 19.7 4.3 13.4 3.8 6.4A2.2 2.2 0 0 1 6 4z'),
  softLine('M15 4a6 6 0 0 1 5 5'),
);
export const Megaphone = /* @__PURE__ */ createIcon(
  'Megaphone',
  softBlock('M10.5 8.5l9-4v13l-9-4z'),
  solid(box(2.5, 7, 8.5, 8, 3)),
  line('M7 15l1.3 5', 3),
);
export const Paperclip = /* @__PURE__ */ createIcon(
  'Paperclip',
  line('M19.2 11.3l-7.3 7.3a4.6 4.6 0 0 1-6.5-6.5l7.8-7.8a3.1 3.1 0 0 1 4.4 4.4l-7.7 7.7a1.6 1.6 0 0 1-2.2-2.2l6.5-6.5'),
);
export const Share2 = /* @__PURE__ */ createIcon(
  'Share2',
  softLine('M6 12l11.5-6.5M6 12l11.5 6.5'),
  solid(dot(6, 12, 3.5)),
  solid(dot(17.5, 5.5, 3.2)),
  solid(dot(17.5, 18.5, 3.2)),
);
export const Quote = /* @__PURE__ */ createIcon(
  'Quote',
  solid('M9.5 5v3.2C7.7 8.6 6.7 9.7 6.5 11.5H8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4.5C3 8.3 5.3 5.5 9.5 5z'),
  soft('M20.5 5v3.2c-1.8.4-2.8 1.5-3 3.3H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-4.5C14 8.3 16.3 5.5 20.5 5z'),
);
export const Languages = /* @__PURE__ */ createIcon(
  'Languages',
  soft(box(2, 2, 13, 12, 4)),
  line('M5.3 11L8.5 4.8 11.7 11M6.5 9h4', 1.8),
  solid('M17 9h1a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4v-2h5a4 4 0 0 0 4-4z'),
);

/* People */
export const User = /* @__PURE__ */ createIcon(
  'User',
  solid(dot(12, 7, 4.7)),
  soft('M12 13.7c-5.2 0-8.7 2.6-8.7 5.7 0 1.5 1 2.6 2.5 2.6h12.4c1.5 0 2.5-1.1 2.5-2.6 0-3.1-3.5-5.7-8.7-5.7z'),
);
export const UserRound = User;
export const Users = /* @__PURE__ */ createIcon(
  'Users',
  solid(dot(9, 7.5, 4.2)),
  soft('M9 13.8c-4.3 0-7.2 2.3-7.2 5.1 0 1.4 1 2.3 2.3 2.3h9.8c1.3 0 2.3-.9 2.3-2.3 0-2.8-2.9-5.1-7.2-5.1z'),
  solid(dot(17.5, 9, 2.9)),
  soft('M17.5 14.2c-.4 0-.8 0-1.2.1 1.2 1.2 1.9 2.7 1.9 4.6 0 .5-.1.9-.2 1.3h2.4c1.2 0 2-.7 2-1.8 0-2.4-2-4.2-4.9-4.2z'),
);
export const Users2 = /* @__PURE__ */ createIcon(
  'Users2',
  solid(dot(12, 7, 3.8)),
  solid('M12 12.3c-3.6 0-6 2.3-6 5.5 0 1.9 1.2 3.2 3 3.2h6c1.8 0 3-1.3 3-3.2 0-3.2-2.4-5.5-6-5.5z'),
  soft(dot(4.5, 9.5, 2.5) + dot(19.5, 9.5, 2.5)),
  soft('M4.6 13.7C2.7 13.8 1 15.3 1 17.4c0 1.2.8 2 2 2h1.2a8 8 0 0 1 .4-5.7zM19.4 13.7c1.9.1 3.6 1.6 3.6 3.7 0 1.2-.8 2-2 2h-1.2a8 8 0 0 0-.4-5.7z'),
);
export const UserPlus = /* @__PURE__ */ createIcon('UserPlus', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), line('M19 6v7M15.5 9.5h7'));
export const UserMinus = /* @__PURE__ */ createIcon('UserMinus', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), line('M15.8 9.5h6.4'));
export const UserX = /* @__PURE__ */ createIcon('UserX', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), line('M16.6 7.1l4.8 4.8M21.4 7.1l-4.8 4.8'));
export const UserCheck = /* @__PURE__ */ createIcon('UserCheck', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), line('M15.7 9.8l2.3 2.3 4.3-4.8'));
export const UserPen = /* @__PURE__ */ createIcon('UserPen', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), line('M16.5 12.3l4.3-4.3', 3.25));
export const UserCog = /* @__PURE__ */ createIcon('UserCog', solid(dot(9.5, 7.3, 4.5)), soft(PERSON), solid(dot(19, 9.5, 3.6) + dot(19, 9.5, 1.4)));
export const IdCard = /* @__PURE__ */ createIcon(
  'IdCard',
  soft(box(2, 3.5, 20, 17, 5)),
  solid(dot(8, 9.7, 2.4)),
  solid('M4.3 16.5c0-2 1.6-3.3 3.7-3.3s3.7 1.3 3.7 3.3z'),
  line('M14.5 9.7h4M14.5 14.2h2.5'),
);
export const PersonStanding = /* @__PURE__ */ createIcon(
  'PersonStanding',
  solid(dot(12, 4, 2.8)),
  line('M5 9.5c4.5 1.3 9.5 1.3 14 0', 2.5),
  line('M12 10.5v4.5M12 15l-3 6.5M12 15l3 6.5', 2.75),
);
export const Whistle = /* @__PURE__ */ createIcon(
  'Whistle',
  soft('M10 8h11a1.5 1.5 0 0 1 1.5 1.5v2.3a1.5 1.5 0 0 1-1.5 1.5h-6z'),
  solid(dot(8.5, 14.5, 6.7) + dot(8.5, 14.5, 2.4)),
  line('M10 4.3l-.4-1.8M14 4.7l1-1.7'),
);

/* Documents and editing */
export const Pencil = /* @__PURE__ */ createIcon('Pencil', softBlock('M14.5 6.5l3 3L8 19l-4 1 1-4z'), block('M16.8 4.2l3 3-1.3 1.3-3-3z'));
export const PencilLine = /* @__PURE__ */ createIcon(
  'PencilLine',
  softBlock('M13.5 6.5l3 3L8 18l-4 1 1-4z'),
  block('M15.8 4.2l3 3-1.3 1.3-3-3z'),
  line('M14 20.5h6.5'),
);
export const SquarePen = /* @__PURE__ */ createIcon('SquarePen', soft(box(2.5, 5.5, 16, 16, 5)), block('M18.7 3.3l2 2-8.4 8.4-2.8.8.8-2.8z'));
export const Edit = SquarePen;
export const NotebookPen = /* @__PURE__ */ createIcon(
  'NotebookPen',
  soft(box(4, 2.5, 15, 19, 4.5)),
  line('M2.5 7.5h3.5M2.5 12h3.5M2.5 16.5h3.5'),
  block('M19.5 9.3l1.7 1.7-6.4 6.4-2.3.6.6-2.3z'),
);
export const ClipboardList = /* @__PURE__ */ createIcon(
  'ClipboardList',
  soft(SHEET),
  solid(box(7.5, 1.8, 9, 5, 2.2)),
  line('M8.3 11.8h7.4M8.3 16.5h4.5'),
);
export const ClipboardCheck = /* @__PURE__ */ createIcon(
  'ClipboardCheck',
  soft(SHEET),
  solid(box(7.5, 1.8, 9, 5, 2.2)),
  line('M8 14.3l2.8 2.8 5-5.5'),
);
export const FileText = /* @__PURE__ */ createIcon('FileText', soft(PAGE), solid(FOLD), line('M8 13.5h8M8 17.7h5'));
export const FileCheck = /* @__PURE__ */ createIcon('FileCheck', soft(PAGE), solid(FOLD), line('M8.2 15l2.6 2.6 5-5.2'));
export const FileDown = /* @__PURE__ */ createIcon('FileDown', soft(PAGE), solid(FOLD), line('M12 12v3'), block('M9.5 15.7h5L12 18.5z'));
export const FileUp = /* @__PURE__ */ createIcon('FileUp', soft(PAGE), solid(FOLD), line('M12 18.5v-3'), block('M9.5 15h5L12 12.2z'));
export const FileWarning = /* @__PURE__ */ createIcon('FileWarning', soft(PAGE), solid(FOLD), line('M12 11.5v3.5'), solid(dot(12, 18.5, 1.4)));
export const FileSpreadsheet = /* @__PURE__ */ createIcon(
  'FileSpreadsheet',
  soft(PAGE),
  solid(FOLD),
  line('M8 13h8v5.5H8zM12 13v5.5M8 15.75h8', 1.7),
);
export const Copy = /* @__PURE__ */ createIcon('Copy', soft(box(8.5, 2, 13.5, 13.5, 4.5)), solid(box(2, 8.5, 13.5, 13.5, 4.5)));
export const CopyPlus = /* @__PURE__ */ createIcon(
  'CopyPlus',
  soft(box(8.5, 2, 13.5, 13.5, 4.5)),
  solid(box(2, 8.5, 13.5, 13.5, 4.5) + 'M7.75 11.75h2v2.5h2.5v2h-2.5v2.5h-2v-2.5h-2.5v-2h2.5z'),
);
export const Save = /* @__PURE__ */ createIcon('Save', soft(box(3, 3, 18, 18, 5)), solid(box(8, 3, 8, 5.5, 1.7)), solid(box(7, 12.5, 10, 8.5, 2)));
export const Archive = /* @__PURE__ */ createIcon(
  'Archive',
  solid(box(2.5, 3.5, 19, 6, 2.5)),
  soft('M4 11h16v5.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 16.5z'),
  line('M10 14.5h4'),
);
export const Bookmark = /* @__PURE__ */ createIcon(
  'Bookmark',
  soft('M9 2.5h6a4 4 0 0 1 4 4v13.2a1.5 1.5 0 0 1-2.4 1.2L12 17.5l-4.6 3.4A1.5 1.5 0 0 1 5 19.7V6.5a4 4 0 0 1 4-4z'),
  line('M9.5 7.5h5'),
);
export const BookmarkPlus = /* @__PURE__ */ createIcon(
  'BookmarkPlus',
  soft('M9 2.5h6a4 4 0 0 1 4 4v13.2a1.5 1.5 0 0 1-2.4 1.2L12 17.5l-4.6 3.4A1.5 1.5 0 0 1 5 19.7V6.5a4 4 0 0 1 4-4z'),
  line('M12 6.5v6.5M8.75 9.75h6.5'),
);
export const BookOpen = /* @__PURE__ */ createIcon(
  'BookOpen',
  solid('M11 5.8C9 4.2 6.3 3.5 3.8 3.5A1.8 1.8 0 0 0 2 5.3v11.4a1.8 1.8 0 0 0 1.8 1.8c2.6 0 5.1.6 7.2 2z'),
  soft('M13 5.8c2-1.6 4.7-2.3 7.2-2.3A1.8 1.8 0 0 1 22 5.3v11.4a1.8 1.8 0 0 1-1.8 1.8c-2.6 0-5.1.6-7.2 2z'),
);
export const Newspaper = /* @__PURE__ */ createIcon(
  'Newspaper',
  soft(box(2, 3.5, 20, 17, 5)),
  solid(box(5.5, 7, 6, 5.5, 1.8)),
  line('M14.7 8h3.5M14.7 11.7h3.5M6.5 16.3h11.7'),
);
export const Inbox = /* @__PURE__ */ createIcon(
  'Inbox',
  soft(box(2.5, 3.5, 19, 17, 5)),
  solid('M2.5 13.5h4.6c.7 0 1.2.4 1.5 1a3.8 3.8 0 0 0 6.8 0c.3-.6.8-1 1.5-1h4.6v2a5 5 0 0 1-5 5h-9a5 5 0 0 1-5-5z'),
);
export const Trash2 = /* @__PURE__ */ createIcon(
  'Trash2',
  solid('M9 4.3a2.3 2.3 0 0 1 2.3-2.3h1.4A2.3 2.3 0 0 1 15 4.3h4.3a1.7 1.7 0 0 1 0 3.4H4.7a1.7 1.7 0 0 1 0-3.4z'),
  soft('M5 9.3h14l-.8 8.9a4.2 4.2 0 0 1-4.2 3.8h-4a4.2 4.2 0 0 1-4.2-3.8z'),
  line('M10 13v5M14 13v5', 2),
);
export const Bold = /* @__PURE__ */ createIcon('Bold', line('M7 4.5h6a3.75 3.75 0 0 1 0 7.5H7zM7 12h7a3.75 3.75 0 0 1 0 7.5H7z', 2.75));
export const Italic = /* @__PURE__ */ createIcon('Italic', line('M10.5 4.5H17M7 19.5h6.5M14 4.5l-4 15', 2.5));
export const Heading2 = /* @__PURE__ */ createIcon(
  'Heading2',
  line('M3 6v12M10.5 6v12M3 12h7.5', 2.5),
  line('M15 11.5c.4-2.5 5.3-2.3 5.3.3 0 2.2-5.3 4-5.3 6.2h5.5'),
);
export const Heading3 = /* @__PURE__ */ createIcon(
  'Heading3',
  line('M3 6v12M10.5 6v12M3 12h7.5', 2.5),
  line('M15 9.7h5.3l-2.8 3.1c4 0 4 5.2.2 5.2-1.3 0-2.2-.5-2.7-1.4'),
);
export const Calculator = /* @__PURE__ */ createIcon(
  'Calculator',
  soft(box(4, 2, 16, 20, 5)),
  solid(box(7.5, 5.5, 9, 4.5, 1.6)),
  solid(dot(8.8, 13.8, 1.3) + dot(12, 13.8, 1.3) + dot(15.2, 13.8, 1.3) + dot(8.8, 17.8, 1.3) + dot(12, 17.8, 1.3) + dot(15.2, 17.8, 1.3)),
);

/* System */
export const Eye = /* @__PURE__ */ createIcon('Eye', soft(EYE), solid(dot(12, 12, 3.9) + dot(13.3, 10.7, 1.1)));
export const EyeOff = /* @__PURE__ */ createIcon('EyeOff', soft(EYE), line(SLASH));
export const Lock = /* @__PURE__ */ createIcon(
  'Lock',
  soft(box(3.5, 9.5, 17, 12.5, 4.5)),
  line('M7.5 9.5V7.3a4.5 4.5 0 0 1 9 0v2.2'),
  solid(dot(12, 14.5, 1.7)),
  line('M12 15v2.7', 2),
);
export const KeyRound = /* @__PURE__ */ createIcon('KeyRound', solid(dot(8, 16, 6) + dot(8, 16, 2.2)), line('M12 12l8.5-8.5M16.5 7.5l3 3', 2.5));
export const ShieldCheck = /* @__PURE__ */ createIcon('ShieldCheck', soft(SHIELD), line('M8 12l3 3 5.3-5.7'));
export const BadgeCheck = /* @__PURE__ */ createIcon(
  'BadgeCheck',
  softBlock('M5.5 5.5h13v13h-13zM12 2.8l9.2 9.2-9.2 9.2L2.8 12z'),
  line('M7.8 12.3l3 3 5.5-6'),
);
export const CloudDownload = /* @__PURE__ */ createIcon('CloudDownload', soft(CLOUD), line('M12 10v4'), block('M9 14.5h6l-3 3.3z'));
export const UploadCloud = /* @__PURE__ */ createIcon('UploadCloud', soft(CLOUD), line('M12 17v-4'), block('M9 12.5h6l-3-3.3z'));
export const CloudOff = /* @__PURE__ */ createIcon('CloudOff', soft(CLOUD), line(SLASH));
export const Wifi = /* @__PURE__ */ createIcon(
  'Wifi',
  solid(dot(12, 18.5, 2.2)),
  line('M7.8 13.8a6 6 0 0 1 8.4 0', 2.75),
  softLine('M3.8 9.6a11.8 11.8 0 0 1 16.4 0', 2.75),
);
export const Satellite = /* @__PURE__ */ createIcon(
  'Satellite',
  softBlock('M3.5 7L7 3.5 10.5 7 7 10.5zM13.5 17l3.5-3.5 3.5 3.5-3.5 3.5z'),
  block('M12 8.7l3.3 3.3-3.3 3.3L8.7 12z'),
  line('M3.5 15.5a5 5 0 0 0 5 5'),
);
export const Monitor = /* @__PURE__ */ createIcon('Monitor', soft(box(2, 3, 20, 14.5, 4.5)), line('M12 17.5V21M7.5 21h9'));
export const Smartphone = /* @__PURE__ */ createIcon('Smartphone', soft(box(5.5, 1.5, 13, 21, 4.5)), line('M10.3 18.5h3.4'));
export const Vibrate = /* @__PURE__ */ createIcon('Vibrate', solid(box(7.5, 3.5, 9, 17, 3.2)), softLine('M3.5 8.5v7M20.5 8.5v7'));
export const Hand = /* @__PURE__ */ createIcon(
  'Hand',
  soft('M6.6 10.5h12.7v5a6.5 6.5 0 0 1-6.5 6.5h-.6c-2.2 0-3.9-.9-5.1-2.7l-3.5-4.7a1.6 1.6 0 0 1 2.5-2l.5.5z'),
  line('M8 11.5V6M11.3 10.5V3.5M14.6 10.5V4.5M17.9 11.5V8', 2.6),
);
export const Bot = /* @__PURE__ */ createIcon(
  'Bot',
  soft(box(2.5, 7.5, 19, 14, 6)),
  solid(dot(8.5, 13.3, 1.8) + dot(15.5, 13.3, 1.8)),
  line('M9.5 17.8h5M12 7.5V5', 2),
  solid(dot(12, 3.7, 1.8)),
);
export const Bug = /* @__PURE__ */ createIcon(
  'Bug',
  soft('M12 8a5.5 5.5 0 0 1 5.5 5.5V16a5.5 5.5 0 0 1-11 0v-2.5A5.5 5.5 0 0 1 12 8z'),
  solid('M8 7.3a4 4 0 0 1 8 0z'),
  line('M6.5 12L3.5 10M6.5 15.5h-4M7.3 18.8L4.7 20.7M17.5 12l3-2M17.5 15.5h4M16.7 18.8l2.6 1.9M12 12v6', 2),
);
export const ScanBarcode = /* @__PURE__ */ createIcon('ScanBarcode', softLine(CORNERS), line('M8 8.5v7M12 8.5v7M16 8.5v7', 2.5));
export const ScanLine = /* @__PURE__ */ createIcon('ScanLine', softLine(CORNERS), line('M7 12h10', 2.5));

/* Time */
export const Clock = /* @__PURE__ */ createIcon('Clock', soft(dot(12, 12, 10)), line('M12 6.5V12l3.7 2.5', 2.5));
export const Clock3 = /* @__PURE__ */ createIcon('Clock3', soft(dot(12, 12, 10)), line('M12 6.5V12h4.7', 2.5));
export const Timer = /* @__PURE__ */ createIcon('Timer', soft(dot(12, 13.5, 8.5)), line('M12 9v4.5M9.5 2.3h5M19 5.8l1.2 1.2', 2.5));
export const TimerOff = /* @__PURE__ */ createIcon('TimerOff', soft(dot(12, 13.5, 8.5)), line('M9.5 2.3h5', 2.5), line(SLASH));
export const History = /* @__PURE__ */ createIcon(
  'History',
  block('M4 3.8v5.5h5.5z'),
  line('M6.8 6.9a8 8 0 1 1-2.5 7.1'),
  line('M12 8.7V13l2.8 1.7'),
);
export const Watch = /* @__PURE__ */ createIcon(
  'Watch',
  solid('M8 5.5l.6-2.3A1.6 1.6 0 0 1 10.2 2h3.6a1.6 1.6 0 0 1 1.6 1.2L16 5.5zM8 18.5l.6 2.3a1.6 1.6 0 0 0 1.6 1.2h3.6a1.6 1.6 0 0 0 1.6-1.2l.6-2.3z'),
  soft(box(5, 5.5, 14, 13, 5)),
  line('M12 9.3V12.3l2 1.4'),
);
export const Calendar = /* @__PURE__ */ createIcon(
  'Calendar',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  solid(box(12.5, 13, 5, 5, 1.7)),
);
export const CalendarDays = /* @__PURE__ */ createIcon(
  'CalendarDays',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  solid(dot(7.8, 13.5, 1.4) + dot(12, 13.5, 1.4) + dot(16.2, 13.5, 1.4) + dot(7.8, 17.5, 1.4) + dot(12, 17.5, 1.4)),
);
export const CalendarCheck = /* @__PURE__ */ createIcon(
  'CalendarCheck',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  line('M8.3 15.2l2.5 2.5 4.8-5'),
);
export const CalendarClock = /* @__PURE__ */ createIcon(
  'CalendarClock',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  line('M11.5 12.5v3.5l2.8 1.7'),
);
export const CalendarRange = /* @__PURE__ */ createIcon(
  'CalendarRange',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  line('M7.3 13.5h5.7M11 17.5h5.7'),
);
export const CalendarDumbbell = /* @__PURE__ */ createIcon(
  'CalendarDumbbell',
  soft(box(3, 4, 18, 17.5, 5)),
  solid(CAL_TOP),
  line('M8 2.5V5M16 2.5V5'),
  line('M8.3 13v5M15.7 13v5M8.3 15.5h7.4'),
);

/* Training */
export const Dumbbell = /* @__PURE__ */ createIcon(
  'Dumbbell',
  soft(box(1, 8.5, 4, 7, 1.8) + box(19, 8.5, 4, 7, 1.8)),
  solid(box(4.5, 5.5, 5, 13, 2.2) + box(14.5, 5.5, 5, 13, 2.2)),
  line('M9.5 12h5', 2.75),
);
export const Weight = /* @__PURE__ */ createIcon(
  'Weight',
  line('M8.7 10.5L7.7 5.8A2.2 2.2 0 0 1 9.9 3h4.2a2.2 2.2 0 0 1 2.2 2.8l-1 4.7', 2.5),
  soft('M12 8.3a7.4 7.4 0 0 1 5.6 12.2c-.5.6-1.3 1-2.1 1h-7c-.8 0-1.6-.4-2.1-1A7.4 7.4 0 0 1 12 8.3z'),
  solid(dot(12, 15.3, 2.6)),
);
export const Scale = /* @__PURE__ */ createIcon('Scale', soft(box(3, 3, 18, 18, 5.5)), solid('M6.5 11.5a5.5 5.5 0 0 1 11 0z'), line('M9 16.5h6'));
export const PushUp = /* @__PURE__ */ createIcon(
  'PushUp',
  solid(dot(19.5, 7, 2.7)),
  line('M15.5 10.5L3 16.7', 3.25),
  line('M14.7 11.5v6', 2.75),
  softLine('M2 21h20'),
);
export const Footprints = /* @__PURE__ */ createIcon(
  'Footprints',
  soft('M3 7.2c0-.9 1-1.4 1.7-.8 1.5 1.2 3.3 1.1 4.4-.2.5-.6 1.3-.7 1.8-.1l4.8 5 4.1 1.3c1.5.5 2.2 1.7 2.2 3.1H2.5z'),
  solid('M2 17.3h20v.2a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z'),
  line('M12 9.3l-2 1.9M14.5 11.8l-2 1.9', 2),
);
export const Bike = /* @__PURE__ */ createIcon(
  'Bike',
  soft(dot(5.5, 16, 4.5) + dot(18.5, 16, 4.5)),
  line(dot(5.5, 16, 3.7)),
  line(dot(18.5, 16, 3.7)),
  line('M5.5 16l4-7.5h6l3 7.5M9.5 8.5L12.3 16l3.2-7.5L14.5 5H17M7.7 5.5H11', 2),
);
export const Flame = /* @__PURE__ */ createIcon(
  'Flame',
  soft('M12.6 1.9c.6 3.7 7 6.3 7 12.4A7.5 7.5 0 0 1 12 22a7.5 7.5 0 0 1-7.5-7.6c0-2.7 1.2-4.8 2.7-6.2.5-.5 1.3-.2 1.4.5.1 1 .5 1.7 1.1 2.1.8-2.7.6-6 1.5-8.5.2-.7 1.3-.9 1.4-.4z'),
  solid('M12.3 12c.4 1.8 3.4 2.8 3.4 5.8A3.7 3.7 0 0 1 12 21.5a3.7 3.7 0 0 1-3.7-3.7c0-2.6 3-3.4 4-5.8z'),
);
export const HeartPulse = /* @__PURE__ */ createIcon('HeartPulse', soft(HEART), line('M2.5 12.5H7l2-3.7 3.5 6.7 2-3h7'));
export const Heart = /* @__PURE__ */ createIcon('Heart', soft(HEART), line('M6 9.3A2.2 2.2 0 0 1 8.2 7.2'));
export const Star = /* @__PURE__ */ createIcon('Star', softBlock(STAR), line(STAR, 2));
export const Activity = /* @__PURE__ */ createIcon('Activity', soft(box(2, 3, 20, 18, 6)), line('M5 12.5h2.7l2.5-5.3 3.6 9.6 2.2-4.3h3'));
export const Gauge = /* @__PURE__ */ createIcon(
  'Gauge',
  soft('M12 3.5A10 10 0 0 0 3.7 19.2c.5.8 1.3 1.3 2.2 1.3h12.2c.9 0 1.7-.5 2.2-1.3A10 10 0 0 0 12 3.5z'),
  line('M12 14.5l4-5', 2.5),
  solid(dot(12, 14.7, 2.5)),
);
export const Zap = /* @__PURE__ */ createIcon('Zap', block('M13.5 3L5 13.5h6L10.5 21 19 10.5h-6z'));
export const Target = /* @__PURE__ */ createIcon('Target', soft(dot(12, 12, 10)), solid(dot(12, 12, 6) + dot(12, 12, 2.3)));
export const Trophy = /* @__PURE__ */ createIcon(
  'Trophy',
  solid('M6.3 2.3h11.4v7.2a5.7 5.7 0 0 1-11.4 0z'),
  softLine('M6 5H2.8v1.3A4 4 0 0 0 6.5 10.3M18 5h3.2v1.3a4 4 0 0 1-3.7 4'),
  line('M12 15v4', 2.5),
  solid(box(7, 18.3, 10, 3.7, 1.8)),
);
export const Medal = /* @__PURE__ */ createIcon(
  'Medal',
  soft('M7.5 2h9a1.5 1.5 0 0 1 1.4 2L15.5 10h-7L6.1 4A1.5 1.5 0 0 1 7.5 2z'),
  solid(dot(12, 15.3, 6.7) + 'M12 11.5l1.2 2.4 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z'),
);
export const Award = /* @__PURE__ */ createIcon(
  'Award',
  soft('M7.3 14l-1.5 6.7a1 1 0 0 0 1.5 1.1L12 19l4.7 2.8a1 1 0 0 0 1.5-1.1L16.7 14z'),
  solid(dot(12, 8.7, 7) + dot(12, 8.7, 2.7)),
);
export const Crown = /* @__PURE__ */ createIcon('Crown', softBlock('M3 7.5L7.5 11.5 12 4.5l4.5 7L21 7.5l-1.5 9h-15z'), line('M5 20.5h14', 2.75));
export const Flag = /* @__PURE__ */ createIcon(
  'Flag',
  softLine('M5 3v18.5'),
  solid('M6.5 4.3c4-2 7.4 1.2 12.2-.1.7-.2 1.3.3 1.3.9v8.1c0 .5-.3.9-.8 1-5 1.3-8.7-1.8-12.7.2z'),
);
export const TrendingUp = /* @__PURE__ */ createIcon(
  'TrendingUp',
  softLine('M3 20.5h18'),
  line('M3.5 15.5l5-5 3.5 3.5 5-5.5'),
  block('M15.5 5H20v4.5z'),
);
export const TrendingDown = /* @__PURE__ */ createIcon(
  'TrendingDown',
  softLine('M3 20.5h18'),
  line('M3.5 5l5 5L12 6.5l5 5.5'),
  block('M20 11v4.5h-4.5z'),
);
export const BarChart3 = /* @__PURE__ */ createIcon('BarChart3', soft(box(3, 13, 5, 8, 2)), soft(box(9.5, 8, 5, 13, 2)), solid(box(16, 3, 5, 18, 2)));
export const ChartNoAxesColumnIncreasing = BarChart3;
export const ChartLine = /* @__PURE__ */ createIcon('ChartLine', soft(box(2.5, 2.5, 19, 19, 5.5)), line('M6.5 15l3.3-4.2 3.2 2.7 4.5-5.5'));
export const LineChart = ChartLine;
export const Recap = /* @__PURE__ */ createIcon('Recap', soft(box(3.5, 2, 17, 20, 5)), line('M8 17.5v-3M12 17.5V11M16 17.5v-10', 2.75));
export const Layers = /* @__PURE__ */ createIcon(
  'Layers',
  block('M12 3.5L3.5 8l8.5 4.5L20.5 8z'),
  line('M3.5 12.5L12 17l8.5-4.5', 2),
  softLine('M3.5 17L12 21.5l8.5-4.5', 2),
);
export const Ruler = /* @__PURE__ */ createIcon('Ruler', softBlock('M3.5 15.5l12-12 5 5-12 12z'), line('M7.8 11.2l2 2M11 8l2.7 2.7M14.2 4.8l2 2', 2));

/* Places */
export const Route = /* @__PURE__ */ createIcon(
  'Route',
  softLine('M8.5 18.5h7a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5h7', 2.75),
  solid(dot(5.5, 18.5, 3.2) + dot(5.5, 18.5, 1)),
  solid(dot(18.5, 5.5, 3.2)),
);
export const Map = /* @__PURE__ */ createIcon(
  'Map',
  solid('M9.3 3.8l5.4 2.4v14l-5.4-2.4z'),
  soft('M7.8 3.9L3.3 5.8A2 2 0 0 0 2 7.7v10.8a1.5 1.5 0 0 0 2.1 1.4l3.7-1.6zM16.2 20.1l4.5-1.9a2 2 0 0 0 1.3-1.9V5.5a1.5 1.5 0 0 0-2.1-1.4l-3.7 1.6z'),
);
export const MapPin = /* @__PURE__ */ createIcon('MapPin', soft(PIN), solid(dot(12, 9.8, 3.4)));
export const MapPinOff = /* @__PURE__ */ createIcon('MapPinOff', soft(PIN), line(SLASH));
export const Navigation = /* @__PURE__ */ createIcon('Navigation', block('M12 3.5L5 20l7-3.7z'), softBlock('M12 3.5L19 20l-7-3.7z'));
export const LocateFixed = /* @__PURE__ */ createIcon(
  'LocateFixed',
  soft(dot(12, 12, 7.5)),
  solid(dot(12, 12, 3.2)),
  line('M12 1.7v3.3M12 19v3.3M1.7 12H5M19 12h3.3'),
);
export const Compass = /* @__PURE__ */ createIcon('Compass', soft(dot(12, 12, 10)), block('M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3z'));
export const Mountain = /* @__PURE__ */ createIcon(
  'Mountain',
  softBlock('M8.5 6.5l-6 13h19L16 11.5l-2.7 3.5z'),
  block('M8.5 6.5L6.7 10.5l1.9 1 1.9-1z'),
);
export const WavesLadder = /* @__PURE__ */ createIcon(
  'WavesLadder',
  softLine('M8 14V6a2.5 2.5 0 0 1 5 0M16 14V6a2.5 2.5 0 0 1 5 0M8 10h8'),
  line('M2.5 19c1.6-1.5 3.2-1.5 4.8 0s3.1 1.5 4.7 0 3.2-1.5 4.8 0 3.1 1.5 4.7 0', 2.5),
);
export const Globe = /* @__PURE__ */ createIcon(
  'Globe',
  soft(dot(12, 12, 10)),
  line('M12 2.7c-5.2 5.4-5.2 13.2 0 18.6 5.2-5.4 5.2-13.2 0-18.6zM2.7 12h18.6', 1.9),
);
export const Globe2 = Globe;
export const House = /* @__PURE__ */ createIcon(
  'House',
  soft('M10.1 2.7a3 3 0 0 1 3.8 0l6 5A3 3 0 0 1 21 10v7a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 17v-7a3 3 0 0 1 1.1-2.3z'),
  solid('M8.7 21.5V16a3.3 3.3 0 0 1 6.6 0v5.5z'),
);
export const Plane = /* @__PURE__ */ createIcon(
  'Plane',
  block('M12 3c.9 0 1.4 1.2 1.4 2.5V9.5l7 4.3v1.7l-7-2v4.3l2 1.5v1.2L12 19.7l-3.4.8v-1.2l2-1.5v-4.3l-7 2v-1.7l7-4.3V5.5C10.6 4.2 11.1 3 12 3z'),
);

/* Media */
export const Play = /* @__PURE__ */ createIcon('Play', block('M7.5 5v14l12-7z'));
export const Pause = /* @__PURE__ */ createIcon('Pause', solid(box(5, 4, 5, 16, 2.2) + box(14, 4, 5, 16, 2.2)));
export const SkipForward = /* @__PURE__ */ createIcon('SkipForward', block('M5.5 6v12l9-6z'), line('M19 5.5v13', 2.75));
export const SkipBack = /* @__PURE__ */ createIcon('SkipBack', block('M18.5 6v12l-9-6z'), line('M5 5.5v13', 2.75));
export const Volume2 = /* @__PURE__ */ createIcon(
  'Volume2',
  block(SPEAKER),
  line('M15.5 9a4.5 4.5 0 0 1 0 6'),
  softLine('M18.3 5.7a9 9 0 0 1 0 12.6'),
);
export const VolumeX = /* @__PURE__ */ createIcon('VolumeX', block(SPEAKER), line('M16.5 9.7l4.6 4.6M21.1 9.7l-4.6 4.6'));
export const Music = /* @__PURE__ */ createIcon(
  'Music',
  softBlock('M9.7 5.5l10.5-2v4.3l-10.5 2z'),
  solid(dot(6.5, 18, 3.4)),
  solid(dot(17, 16, 3.4)),
  line('M9.7 18V5.5l10.5-2V16', 2),
);
export const Music2 = /* @__PURE__ */ createIcon('Music2', solid(dot(9, 17.5, 4.2)), line('M13 17.5V3c.5 3.2 5.3 3 5.3 7.2', 2.5));
export const AudioLines = /* @__PURE__ */ createIcon('AudioLines', line('M12 3.5v17M8 7.5v9M16 7.5v9', 2.5), softLine('M4 10.5v3M20 10.5v3'));
export const Film = /* @__PURE__ */ createIcon('Film', soft(box(2.5, 3.5, 19, 17, 5)), block('M10.3 9v6l5-3z'));
export const Camera = /* @__PURE__ */ createIcon('Camera', soft(CAMERA), solid(dot(12, 13, 4.5) + dot(12, 13, 1.9)));
export const CameraOff = /* @__PURE__ */ createIcon('CameraOff', soft(CAMERA), line(SLASH));
export const Aperture = /* @__PURE__ */ createIcon(
  'Aperture',
  soft(dot(12, 12, 10)),
  line('M14.3 2.7L9.7 11M21.2 9.5h-9.7M18.9 18.3L14 10M9.7 21.3l4.6-8.3M2.8 14.5h9.7M5.1 5.7L10 14', 1.8),
);
export const Image = /* @__PURE__ */ createIcon('Image', soft(box(2.5, 3, 19, 18, 5.5)), solid(dot(8, 8.3, 2)), solid(HILLS));
export const ImageIcon = Image;
export const ImageOff = /* @__PURE__ */ createIcon('ImageOff', soft(box(2.5, 3, 19, 18, 5.5)), solid(dot(8, 8.3, 2)), line(SLASH));
export const ImagePlus = /* @__PURE__ */ createIcon(
  'ImagePlus',
  soft('M7 5h6.5v1.5a4 4 0 0 0 4 4H19V17a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5v-7a5 5 0 0 1 5-5z'),
  solid('M2 17l3.5-3.2a2 2 0 0 1 2.7 0l1.3 1.2 2.6-2.7a2 2 0 0 1 2.9 0l4 4.2V17a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z'),
  line('M19 1.5v7M15.5 5h7'),
);
export const Images = /* @__PURE__ */ createIcon(
  'Images',
  softLine('M2.7 8.5v8.3a4.5 4.5 0 0 0 4.5 4.5H16'),
  soft(box(6, 2, 16, 15.5, 4.5)),
  solid(dot(10.7, 6.7, 1.7)),
  solid('M6 13.3l2.8-2.3a2 2 0 0 1 2.5 0l1.4 1.1 2.5-2.6a2 2 0 0 1 2.9 0L22 13.3A4.5 4.5 0 0 1 17.5 17.5h-7A4.5 4.5 0 0 1 6 13.3z'),
);
export const Palette = /* @__PURE__ */ createIcon(
  'Palette',
  soft('M12 2a10 10 0 0 0 0 20c1.7 0 2.4-1.2 2-2.6-.5-1.6.4-2.9 2-2.9h2a4 4 0 0 0 4-4C22 6.7 17.5 2 12 2z'),
  solid(dot(7, 12.5, 1.7) + dot(9, 7.5, 1.7) + dot(14.5, 6.9, 1.7)),
);
export const SwatchBook = /* @__PURE__ */ createIcon(
  'SwatchBook',
  solid(box(2.5, 2.5, 7.5, 19, 3.2) + dot(6.25, 17.5, 1.4)),
  soft('M11.5 7.7l2.3-2.3a3 3 0 0 1 4.2 0l1.5 1.5a3 3 0 0 1 0 4.2l-8 8zM18 14.3h.5a3.6 3.6 0 0 1 0 7.2h-7.6z'),
);

/* Food */
export const UtensilsCrossed = /* @__PURE__ */ createIcon(
  'UtensilsCrossed',
  soft('M4 15.5a8 8 0 0 1 16 0z'),
  solid(dot(12, 5.2, 1.9)),
  line('M2.5 19h19', 2.75),
  line('M8 12.7a4.5 4.5 0 0 1 2.7-2.3', 2),
);
export const Utensils = /* @__PURE__ */ createIcon(
  'Utensils',
  line('M4.5 3v4.5a3.25 3.25 0 0 0 6.5 0V3M7.75 3v18'),
  soft('M19.5 4v9.5H15V9c0-3 1.2-5.3 2.8-6.3.8-.5 1.7.2 1.7 1.3z'),
  line('M18.5 13v8'),
);
export const ChefHat = /* @__PURE__ */ createIcon(
  'ChefHat',
  soft('M12 2a5 5 0 0 1 4.7 3.2A4.7 4.7 0 0 1 18 14.5V16.5H6v-2A4.7 4.7 0 0 1 7.3 5.2 5 5 0 0 1 12 2z'),
  solid(box(6, 18, 12, 4, 1.8)),
  line('M10 13.5V11M14 13.5V11', 2),
);
export const Apple = /* @__PURE__ */ createIcon(
  'Apple',
  soft('M12 7.5c1.4-1 2.7-1.3 4-1.2 3 .3 5 2.9 5 6.2 0 4.7-3.3 9.5-6.3 9.5-1 0-1.7-.5-2.7-.5s-1.7.5-2.7.5C6.3 22 3 17.2 3 12.5c0-3.3 2-5.9 5-6.2 1.3-.1 2.6.2 4 1.2z'),
  solid('M12.2 5.7c0-2.4 1.6-4 4.3-4.2 0 2.7-1.7 4.2-4.3 4.2z'),
  line('M6.8 12.5A2.8 2.8 0 0 1 9 9.7'),
);
export const Drumstick = /* @__PURE__ */ createIcon(
  'Drumstick',
  soft('M13.7 2.3c4.6 0 8 3.2 8 7.4 0 4.8-4.5 7.3-9 7.3-3.5 0-5.7-2.1-5.7-5.6 0-4.6 2.2-9.1 6.7-9.1z'),
  line('M8.3 15.7L5 19', 3),
  solid(dot(3.7, 18.3, 2)),
  solid(dot(5.7, 20.3, 2)),
  line('M13.5 6.2a4.3 4.3 0 0 0-2.6 3.5'),
);
export const Coffee = /* @__PURE__ */ createIcon(
  'Coffee',
  soft('M3 8h14v6.5a6.5 6.5 0 0 1-6.5 6.5h-1A6.5 6.5 0 0 1 3 14.5z'),
  line('M17.5 10h.7a3 3 0 0 1 0 6h-1.5M7.7 2.5V5M12.3 2.5V5'),
);
export const CupSoda = /* @__PURE__ */ createIcon(
  'CupSoda',
  soft('M5.5 10h13l-1 9.2a3.3 3.3 0 0 1-3.3 2.8H9.8a3.3 3.3 0 0 1-3.3-2.8z'),
  solid(box(3.7, 6, 16.6, 3.2, 1.6)),
  line('M12 6l1-3.5h3'),
);
export const GlassWater = /* @__PURE__ */ createIcon(
  'GlassWater',
  soft('M4.3 2.3h15.4l-1.5 16.1a4 4 0 0 1-4 3.6H9.8a4 4 0 0 1-4-3.6z'),
  solid('M5.1 11c2.3-1.5 4.6-1.5 6.9 0s4.6 1.5 6.9 0l-.7 7.4a4 4 0 0 1-4 3.6H9.8a4 4 0 0 1-4-3.6z'),
);
export const Milk = /* @__PURE__ */ createIcon(
  'Milk',
  solid(box(7.5, 2, 9, 3.3, 1.4)),
  soft('M8 6.5h8l2 3.5v8a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4v-8z'),
  solid('M6 12.5h12v5H6z'),
);
export const Cookie = /* @__PURE__ */ createIcon(
  'Cookie',
  soft(dot(12, 12, 10)),
  solid(dot(8.3, 8.5, 1.7) + dot(14.8, 7.8, 1.4) + dot(8.5, 15.2, 1.5) + dot(15.2, 14.5, 2)),
);
export const Leaf = /* @__PURE__ */ createIcon(
  'Leaf',
  soft('M20.5 3.5c.6 8-1.7 16-9.5 16A6.5 6.5 0 0 1 4.5 13c0-6.5 7-9.5 16-9.5z'),
  line('M3.5 21c2-5 5.5-8.5 10-10.5'),
);
export const Cake = /* @__PURE__ */ createIcon(
  'Cake',
  soft(box(3, 10.5, 18, 11, 4)),
  solid('M3 14.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4c-1.5 2-3 2-4.5 0-1.5 2-3 2-4.5 0-1.5 2-3 2-4.5 0-1.5 2-3 2-4.5 0z'),
  line('M12 10V7'),
  solid(dot(12, 3.7, 1.6)),
);
export const Droplets = /* @__PURE__ */ createIcon(
  'Droplets',
  soft('M17.3 2c1.8 2 3.9 3.8 3.9 6.2a3.9 3.9 0 0 1-7.8 0c0-2.4 2.1-4.2 3.9-6.2z'),
  solid('M8.8 7.3c.4-.4 1-.4 1.4 0 2.6 2.7 5.3 5.4 5.3 8.7a6 6 0 0 1-12 0c0-3.3 2.7-6 5.3-8.7z'),
);
export const ShoppingCart = /* @__PURE__ */ createIcon(
  'ShoppingCart',
  soft('M6.3 6.5h13.6a1.7 1.7 0 0 1 1.6 2.1l-1.1 4.3a2.5 2.5 0 0 1-2.4 1.9H7.9z'),
  line('M2.5 3.5h1.6a1.5 1.5 0 0 1 1.5 1.2L7.5 14.7a2 2 0 0 0 2 1.6H18'),
  solid(dot(9.7, 20.2, 1.8) + dot(17, 20.2, 1.8)),
);
export const ShoppingBag = /* @__PURE__ */ createIcon(
  'ShoppingBag',
  soft('M6.5 7.5h11A2.5 2.5 0 0 1 20 9.8l.7 8.2a3.7 3.7 0 0 1-3.7 4H7a3.7 3.7 0 0 1-3.7-4L4 9.8a2.5 2.5 0 0 1 2.5-2.3z'),
  line('M8.5 11V6a3.5 3.5 0 0 1 7 0v5'),
);
export const Gift = /* @__PURE__ */ createIcon(
  'Gift',
  soft('M4 12.5h16v5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 17.5z'),
  solid(box(2.5, 7, 19, 5, 2)),
  line('M12 13v8.5'),
  line('M12 7C8.8 7 6.8 5.5 7.3 3.9S11 3 12 7c1-4 4.2-4.7 4.7-3.1S15.2 7 12 7z', 2),
);
export const Coins = /* @__PURE__ */ createIcon('Coins', soft(dot(16, 16, 6)), solid(dot(8.5, 8.5, 6.5) + dot(8.5, 8.5, 2.5)));
export const ThumbsUp = /* @__PURE__ */ createIcon(
  'ThumbsUp',
  soft('M9 10.5l3.3-7.3A2 2 0 0 1 14.2 2c1.6 0 2.6 1.3 2.4 2.9L16 9h3a3 3 0 0 1 3 3.5l-1.1 6a3.6 3.6 0 0 1-3.5 3H9z'),
  solid(box(2, 10, 5, 11.5, 2)),
);

/* Brands */
export const Instagram = /* @__PURE__ */ createIcon('Instagram', soft(box(2, 2, 20, 20, 6.5)), line(dot(12, 12, 4.2)), solid(dot(17.3, 6.7, 1.5)));
export const Facebook = /* @__PURE__ */ createIcon('Facebook', soft(dot(12, 12, 10)), line('M16 6.5h-1a3 3 0 0 0-3 3V21.5M8.8 13h6.4', 2.75));
export const Twitter = /* @__PURE__ */ createIcon('Twitter', line('M5 4.5L19 19.5', 3.5), line('M19 4.5L13.5 10.5M10.5 13.5L5 19.5'));

/* Nature and fun */
export const Sun = /* @__PURE__ */ createIcon(
  'Sun',
  solid(dot(12, 12, 4.8)),
  softLine('M12 2v1.7M12 20.3V22M2 12h1.7M20.3 12H22M4.9 4.9l1.2 1.2M17.9 17.9l1.2 1.2M4.9 19.1l1.2-1.2M17.9 6.1l1.2-1.2'),
);
export const Moon = /* @__PURE__ */ createIcon('Moon', block('M19.7 14.7A8.5 8.5 0 1 1 9.3 4.3a7 7 0 0 0 10.4 10.4z'), soft(dot(18, 5.5, 2)));
export const Sunrise = /* @__PURE__ */ createIcon(
  'Sunrise',
  solid('M6 16.5a6 6 0 0 1 12 0z'),
  line('M2.5 20.5h19', 2.5),
  softLine('M12 3.5v3M4.3 8.3l2 2M19.7 8.3l-2 2'),
);
export const Sparkles = /* @__PURE__ */ createIcon(
  'Sparkles',
  block('M10 4c.9 4.7 2.3 6.1 7 7-4.7.9-6.1 2.3-7 7-.9-4.7-2.3-6.1-7-7 4.7-.9 6.1-2.3 7-7z'),
  softBlock('M18.7 15.7c.4 1.8 1 2.4 2.8 2.8-1.8.4-2.4 1-2.8 2.8-.4-1.8-1-2.4-2.8-2.8 1.8-.4 2.4-1 2.8-2.8z'),
);
export const Lightbulb = /* @__PURE__ */ createIcon(
  'Lightbulb',
  soft('M12 1.8A7.6 7.6 0 0 0 7.5 15.5c.6.5 1 1.1 1 1.9h7c0-.8.4-1.4 1-1.9A7.6 7.6 0 0 0 12 1.8z'),
  solid(box(8.3, 18.7, 7.4, 3.5, 1.7)),
  line('M12 16.5v-5M9.5 9.3l2.5 2.2 2.5-2.2', 2),
);
export const FlaskConical = /* @__PURE__ */ createIcon(
  'FlaskConical',
  soft('M9 3v5.5L4 17.5A3 3 0 0 0 6.6 22h10.8a3 3 0 0 0 2.6-4.5l-5-9V3z'),
  solid('M6 14h12l2 3.5a3 3 0 0 1-2.6 4.5H6.6A3 3 0 0 1 4 17.5z'),
  line('M8 2.8h8'),
);
export const PartyPopper = /* @__PURE__ */ createIcon(
  'PartyPopper',
  softBlock('M8.5 9L3.5 20.5 15 15.5z'),
  line('M12.5 8c0-2.3 1-4 3-4.7M16 11.5c2-.8 3.7-.4 5 1'),
  solid(dot(19.8, 5.2, 1.5) + dot(8.5, 4, 1.3) + dot(19.5, 18, 1.3)),
);
export const PawPrint = /* @__PURE__ */ createIcon(
  'PawPrint',
  solid('M12 11.2c2.4 0 3.8 1.8 4.9 3.5 1.2 1.8.9 4.2-.7 5.2-1.4.9-2.7.2-4.2.2s-2.8.7-4.2-.2c-1.6-1-1.9-3.4-.7-5.2 1.1-1.7 2.5-3.5 4.9-3.5z'),
  soft(dot(4.3, 11.3, 2.3) + dot(8.7, 5.6, 2.6) + dot(15.3, 5.6, 2.6) + dot(19.7, 11.3, 2.3)),
);
