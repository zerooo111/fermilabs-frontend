import { describe, expect, it } from 'vitest';
import { sameDecimal, stepDecimal } from './step';

const up = { direction: 1 as const };
const down = { direction: -1 as const };

describe('stepDecimal', () => {
  it('adds without float drift', () => {
    expect(stepDecimal('0.1', { ...up, step: 0.2 })).toBe('0.3');
    expect(stepDecimal('0.7', { ...up, step: '0.1' })).toBe('0.8');
  });

  it('keeps the digits the field already has', () => {
    expect(stepDecimal('64250.5', { ...up, step: 0.5 })).toBe('64251.0');
    expect(stepDecimal('1.2345', { ...down, step: 0.01 })).toBe('1.2245');
    expect(stepDecimal('100', { ...up, step: 0.001 })).toBe('100.001');
  });

  it('steps ten at a time with a multiplier', () => {
    expect(stepDecimal('10', { ...up, step: 0.5, multiplier: 10 })).toBe('15.0');
  });

  it('leaves an empty field empty', () => {
    // One tick is a real price: ArrowUp must not write it into a blank field.
    expect(stepDecimal('', { ...up, step: 0.01 })).toBeNull();
    expect(stepDecimal('', { ...down, step: 0.01 })).toBeNull();
    expect(stepDecimal('  ', { ...up, step: 1, multiplier: 10 })).toBeNull();
    expect(stepDecimal('.', { ...up, step: 1 })).toBeNull();
    // A typed zero is a value, and steps.
    expect(stepDecimal('0', { ...up, step: 0.5 })).toBe('0.5');
  });

  it('stops at zero unless negatives are allowed', () => {
    expect(stepDecimal('0.3', { ...down, step: 0.5 })).toBe('0.0');
    expect(stepDecimal('0.3', { ...down, step: 0.5, allowNegative: true })).toBe('-0.2');
    expect(stepDecimal('-0.2', { ...up, step: 0.5, allowNegative: true })).toBe('0.3');
  });

  it('reads tiny ticks given as numbers', () => {
    expect(stepDecimal('0.00000012', { ...up, step: 1e-8 })).toBe('0.00000013');
  });

  it('leaves the field alone when it cannot step exactly', () => {
    // Finer than the field allows.
    expect(stepDecimal('1.5', { ...up, step: 0.001, decimalScale: 2 })).toBeNull();
    // Not a plain decimal.
    expect(stepDecimal('$1.5', { ...up, step: 1 })).toBeNull();
    expect(stepDecimal('1e3', { ...up, step: 1 })).toBeNull();
    // Not a usable step.
    expect(stepDecimal('1', { ...up, step: 0 })).toBeNull();
    expect(stepDecimal('1', { ...up, step: Number.NaN })).toBeNull();
    expect(stepDecimal('1', { ...up, step: '-1' })).toBeNull();
  });

  it('handles values beyond the safe integer range', () => {
    expect(stepDecimal('9007199254740993', { ...up, step: 1 })).toBe('9007199254740994');
  });
});

describe('sameDecimal', () => {
  it('ignores the trailing zeros a step up and back leaves', () => {
    expect(sameDecimal('59000.0', '59000')).toBe(true);
    expect(sameDecimal('1.5000', '1.5')).toBe(true);
    expect(sameDecimal('0.10', '.1')).toBe(true);
  });

  it('tells different numbers apart, to the last digit', () => {
    expect(sameDecimal('59000.5', '59000')).toBe(false);
    expect(sameDecimal('9007199254740993', '9007199254740992')).toBe(false);
    expect(sameDecimal('0.000000000000000001', '0')).toBe(false);
  });

  it('counts an empty field as zero', () => {
    expect(sameDecimal('', '')).toBe(true);
    expect(sameDecimal('', '0.0')).toBe(true);
    expect(sameDecimal('', '59000')).toBe(false);
  });

  it('compares anything else as text', () => {
    expect(sameDecimal('1e-7', '1e-7')).toBe(true);
    expect(sameDecimal('1e-7', '0.0000001')).toBe(false);
  });
});
