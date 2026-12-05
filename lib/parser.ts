const textDec = new TextDecoder();
const textEnc = new TextEncoder();

export const ERROR_STACK_UNDER_FLOW = 1;
export const ERROR_LINE_BREAK_WITHOUT_LINE_END = 2;
export const ERROR_LINE_START_UNKNOWN_CHARACTER = 3;
export const ERROR_STRUCTUAL_CHARACTER_INLINE = 4;
export const ERROR_NO_WORDS_ALLOWED_AFTER_ELEMENT_END = 5;
export const ERROR_INLINE_EL_END_BEFORE_START = 6;
export const ERROR_INLINE_EL_START_AFTER_START = 7;
export const ERROR_INLINE_EL_NO_END = 8;
export const ERROR_UNEXPECTED_EOF = 9;
export const ERROR_NAMES = [
  "stackUnderFlow",
  "breakWithoutLineEnd",
  "lineStartUnknownCharcter",
  "structualCharacterInline",
  "noWordsAllowedAfterElementEnd",
  "inlineElEndBeforeStart",
  "inlineElStartAfterStart",
  "inlineElNoEnd",
  "unexpectedEof",
];

// syntax errors
export const BIT_ERROR = 1 << 31;
export const BIT_SUGAR = 1 << 30;
export const BIT_END = 1 << 29;
export const BIT_EL = 1 << 28;
export const BIT_WORD = 1 << 27;

export const INFO_BITS =
  BIT_ERROR | BIT_END | BIT_EL | BIT_WORD;

/**
 * `\\`
 */
export const CHAR_EL_START = 92;
/**
 * `,`
 */
export const CHAR_EL_CONTINUE = 44;
/**
 * `-`
 */
export const CHAR_EL_INLINE = 45;
/**
 * `/`
 */
export const CHAR_EL_END = 47;
/**
 * `=`
 */
export const CHAR_BUF = 61;
/**
 * `\\n`
 */
export const CHAR_LINE_BREAK = 10;
/**
 * `;`
 */
export const CHAR_LINE_END = 59;
/**
 * `'`
 */
export const CHAR_WORD_SEP = 39;

export const burstCoreParse = (
  buf: ArrayLike<number>,
  lex: ArrayLike<number>,
) => {
  const ret: number[] = [];
  let stack = -1;
  const LINE_HEAD = 0;
  const EL_START_INNER = 1;
  const EL_ANNOT_INNER = 2;
  const EL_CONTINUE_INNER = 3;
  const EL_END_INNER = 4; // inner contents are not allowed
  const EL_INLINE_HEAD = 5;
  const EL_INLINE_FOOT = 6;
  const AFTER_LINE_END = 7;

  let state = 0;
  // cr=buf[lex[i]], cp=lex[i], lastCp=lex[i+1]
  type ProcSign = (i: number, cr: number, cp: number, lastCp: number) => void;


  const lineInnerTemplate =
    (
      elStart: ProcSign,
      elEnd: ProcSign,
      lineEnd: ProcSign,
      lineBreak: ProcSign,
      elAdditional: number,
    ): ProcSign =>
      (i, cr, cp, lastCp) => {
        switch (cr) {
          case CHAR_LINE_END: {
            lineEnd(i, cr, cp, lastCp);
            break;
          }
          case CHAR_EL_START: {
            elStart(i, cr, cp, lastCp);
            break;
          }
          case CHAR_EL_CONTINUE: {
            throw new Error('Unreachable');
          }
          case CHAR_EL_END: {
            elEnd(i, cr, cp, lastCp);
            break;
          }
          case CHAR_EL_INLINE: {
            ret.push(cp, 0 | BIT_WORD | BIT_END | elAdditional);
            break;
          }
          case CHAR_LINE_BREAK: {
            lineBreak(i, cr, cp, lastCp);
            break;
          }
          default: {
            ret.push(cp, 0 | BIT_WORD | elAdditional);
            break;
          }
        }
      };
  const lineInner = (additionalInfo: number) =>
    lineInnerTemplate(
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_STRUCTUAL_CHARACTER_INLINE | BIT_ERROR);
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_STRUCTUAL_CHARACTER_INLINE | BIT_ERROR);
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, 0 | BIT_END);
        state = AFTER_LINE_END;
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_LINE_BREAK_WITHOUT_LINE_END | BIT_ERROR);
        state = LINE_HEAD;
      },
      additionalInfo,
    );

  const processes: ProcSign[] = [
    // lineHead
    (_i, cr, cp, lastCp) => {
      switch (cr) {
        case CHAR_LINE_END: {
          ret.push(cp, 0 | BIT_END);
          state = AFTER_LINE_END;
          break;
        }
        case CHAR_EL_START: {
          const pp = ret.length;
          ret.push(cp, stack);
          stack = pp;
          state = EL_START_INNER;
          break;
        }
        case CHAR_WORD_SEP: {
          ret.push(cp, 0 | BIT_EL | BIT_WORD | BIT_END);
          state = EL_ANNOT_INNER;
          break;
        }
        case CHAR_EL_CONTINUE: {
          ret.push(cp, 0 | BIT_WORD | BIT_END);
          state = EL_CONTINUE_INNER;
          break;
        }
        case CHAR_EL_END: {
          const ls = stack;
          stack = stack === -1 ? -1 : ret[stack | 1];
          if (ls === -1) {
            ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
          } else if (lastCp - cp !== 1) {
            const pp = ret.length;
            ret.push(
              cp,
              ERROR_NO_WORDS_ALLOWED_AFTER_ELEMENT_END | BIT_ERROR,
            );
            ret[ls | 1] = pp | BIT_EL;
          } else {
            const pp = ret.length;
            ret.push(cp, ls | BIT_EL | BIT_END);
            ret[ls | 1] = pp | BIT_EL;
          }
          state = EL_END_INNER;
          break;
        }
        case CHAR_EL_INLINE: {
          const pp = ret.length;
          ret.push(cp, stack);
          stack = pp;

          state = EL_INLINE_HEAD;
          break;
        }
        case CHAR_LINE_BREAK: {
          ret.push(
            cp,
            ERROR_LINE_BREAK_WITHOUT_LINE_END | BIT_ERROR,
          );
          break;
        }
        default: {
          ret.push(
            cp,
            ERROR_LINE_START_UNKNOWN_CHARACTER | BIT_ERROR,
          );
          break;
        }
      }
    },
    // elStartInner
    lineInner(BIT_EL),
    // elAnnotInner
    lineInner(BIT_EL),
    // elContinueInner
    lineInner(0),
    // elEndInner
    (_i, cr, cp, _lastCp) => {
      switch (cr) {
        case CHAR_LINE_END: {
          ret.push(cp, 0 | BIT_END);
          state = AFTER_LINE_END;
          break;
        }
        case CHAR_LINE_BREAK: {
          ret.push(
            cp,
            ERROR_LINE_BREAK_WITHOUT_LINE_END | BIT_ERROR,
          );
          state = AFTER_LINE_END;
          break;
        }
        default: {
          ret.push(
            cp,
            ERROR_NO_WORDS_ALLOWED_AFTER_ELEMENT_END | BIT_ERROR,
          );
          break;
        }
      }
    },
    // elInlineHead
    lineInnerTemplate(
      (_i, _cr, cp, _lastCp) => {
        const pp = ret.length;
        ret.push(cp, stack);
        stack = pp;
        state = EL_INLINE_FOOT;
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_INLINE_EL_END_BEFORE_START | BIT_ERROR);
      },
      (_i, _cr, cp, _lastCp) => {
        const ls = stack;
        stack = stack === -1 ? -1 : ret[stack | 1];
        if (ls === -1) {
          ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
        } else {
          const pp = ret.length;
          ret.push(cp, ls | BIT_SUGAR | BIT_EL | BIT_END);
          ret[ls | 1] = pp | BIT_SUGAR | BIT_EL;
        }
        state = AFTER_LINE_END;
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_LINE_BREAK_WITHOUT_LINE_END | BIT_ERROR);
        state = LINE_HEAD;
      },
      BIT_SUGAR | BIT_EL,
    ),
    // elInlineFoot
    lineInnerTemplate(
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_INLINE_EL_START_AFTER_START | BIT_ERROR);
      },
      (_i, _cr, cp, lastCp) => {
        let posSugarEnd;
        let noerr = 1;
        {
          const ls = stack;
          posSugarEnd = ls;
          stack = stack === -1 ? -1 : ret[stack | 1];
          if (ls === -1) {
            ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
          } else if (lastCp - cp !== 1) {
            noerr = 0;
            ret.push(
              cp,
              ERROR_NO_WORDS_ALLOWED_AFTER_ELEMENT_END | BIT_ERROR,
            );
          }
        }
        {
          const ls = stack;
          stack = stack === -1 ? -1 : ret[stack | 1];
          if (ls === -1) {
            ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
          } else {
            const pp = ret.length;
            if (noerr) {
              ret.push(
                cp,
                ls | BIT_SUGAR | BIT_EL | BIT_END,
              );
            }
            ret[ls | 1] = pp | BIT_SUGAR | BIT_EL;
            ret[posSugarEnd | 1] = BIT_SUGAR | BIT_WORD | BIT_END;
          }
        }
        state = EL_END_INNER;
      },
      (_i, _cr, cp, _lastCp) => {
        ret.push(cp, ERROR_INLINE_EL_NO_END | BIT_ERROR);
        state = AFTER_LINE_END;
      },
      (_i, _cr, cp, _lastCp) => {
        let posSugarEnd;
        {
          const ls = stack;
          posSugarEnd = ls;
          stack = stack === -1 ? -1 : ret[stack | 1];
          if (ls === -1) {
            ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
          }
        }
        {
          const ls = stack;
          stack = stack === -1 ? -1 : ret[stack | 1];
          if (ls === -1) {
            ret.push(cp, ERROR_STACK_UNDER_FLOW | BIT_ERROR);
          } else {
            const pp = ret.length;

            ret.push(cp, ERROR_INLINE_EL_NO_END | BIT_ERROR);
            ret[ls | 1] = pp | BIT_SUGAR | BIT_EL;
            ret[posSugarEnd | 1] = BIT_SUGAR | BIT_WORD | BIT_END;
          }
        }
        state = LINE_HEAD;
      },
      BIT_SUGAR,
    ),
    // afterLineEnd
    (_i, cr) => {
      switch (cr) {
        case CHAR_LINE_BREAK: {
          state = LINE_HEAD;
          break;
        }
      }
    },
  ];

  let lastCp = lex[0];
  for (let i = 0; i < lex.length; i++) {
    const cp = lex[(i + 1)] ?? buf.length;
    processes[state](i, buf[lastCp], lastCp, cp);
    lastCp = cp;
  }
  while (stack !== -1) {
    const ls = stack;
    stack = ret[stack + 1];
    const pp = ret.length;
    ret.push(
      buf.length,
      ERROR_UNEXPECTED_EOF | BIT_ERROR,
    );
    ret[ls + 1] = pp | BIT_EL;
  }
  return ret;
}
export const burstCoreParsedToString = (src: Uint8Array, parsed: number[]) => {
  const ret: string[] = [];
  let lastOp0 = 0;
  for (let i = 0; i < parsed.length >>> 1; i++) {
    const op0 = parsed[(i + 1) << 1] ?? src.length;
    const op1 = parsed[(i << 1) | 1];
    const flg = op1 & 0xf8000000;
    ret.push(
      `${i}=${textDec.decode(src.subarray(lastOp0, op0)).replaceAll(/\n/g, "\\n")}: `,
    );
    ret.push(`!${op1 & 0x7ffffff}!`);
    flg & BIT_ERROR &&
      ret.push(
        `err[${op1 & 0x7ffffff}=${ERROR_NAMES[(op1 & 0x7ffffff) - 1]}]`,
      );
    flg & BIT_SUGAR && ret.push(`Sugar`);
    flg & BIT_EL && ret.push(`El`);
    flg & BIT_WORD && ret.push(`Word`);
    flg & BIT_END && ret.push(`End`);
    ret.push("\n");
    lastOp0 = op0;
  }
  return ret.join("");
}
export const burstCoreLex = (buf: ArrayLike<number>) => {
  const reta: number[] = [];
  const LINE_HEAD = 0;
  const IN_LINE = 1;
  const LINE_END = 2;
  const IN_BUF = 3;
  let state = 0;
  let bufSep = 0;
  const processes: ((i: number, cr: number) => void)[] = [
    // lineHead
    (i, cr) => {
      reta.push(i);
      if (
        cr === CHAR_EL_START ||
        cr === CHAR_EL_CONTINUE ||
        cr === CHAR_WORD_SEP ||
        cr === CHAR_EL_INLINE ||
        cr === CHAR_EL_END
      ) {
        state = IN_LINE;
      } else if (cr === CHAR_LINE_BREAK) {
        state = LINE_HEAD;
      } else {
        state = LINE_END;
      }
    },
    // inLine
    (i, cr) => {
      if (cr === CHAR_BUF) {
        state = IN_BUF;
      } else if (
        cr === CHAR_EL_INLINE ||
        cr === CHAR_WORD_SEP ||
        cr === CHAR_EL_START ||
        cr === CHAR_EL_END
      ) {
        reta.push(i,);
      } else if (cr === CHAR_LINE_END) {
        reta.push(i,);
        state = LINE_END;
      } else if (cr === CHAR_LINE_BREAK) {
        reta.push(i,);
        state = LINE_HEAD;
      }
    },
    // lineEnd
    (i, cr) => {
      if (cr === CHAR_LINE_BREAK) {
        reta.push(i,);
        state = LINE_HEAD;
      }
    },
    // inBuf
    (_i, cr) => {
      if (bufSep === 0) {
        bufSep = cr;
      } else if (cr === bufSep) {
        bufSep = 0;
        state = IN_LINE;
      }
    },
  ];
  for (let i = 0; i < buf.length; i++) {
    const cr = buf[i];
    processes[state](i, cr);

  }
  return reta;
}

export const burstCoreStrToArr = (str: string) => {
  return textEnc.encode(str);
}

export const burstCoreArrToStr = (arr: Uint8Array) => {
  return textDec.decode(arr);
}
