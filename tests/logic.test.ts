import { describe, expect, it } from 'vitest'
import { classify, detectAnswers, profile, type ClassifyContext } from '@/engine/classify'
import { ROI_DEFAULT, roi } from '@/engine/roi'
import { detectType, extractFields } from '@/lib/extract'

const ctx: ClassifyContext = { direction: 'Import', origin: 'CN', from: 'CN', to: 'SE' }

describe('klassificering', () => {
  const flaska = profile('flaska')!
  it('låter svaret på följdfrågan avgöra koden', () => {
    const mat = 'Rostfritt stål'
    expect(classify(flaska, { vacuum: 'Ja', mat }, ctx).kn).toBe('96170000')
    expect(classify(flaska, { vacuum: 'Nej', mat }, ctx).kn).toMatch(/^7323/)
  })
  it('läser svar ur produkttexten', () => {
    expect(detectAnswers(flaska, 'Termosflaska i rostfritt stål').vacuum).toBe('Ja')
  })
  it('skiljer handel inom EU från import', () => {
    const inom = classify(flaska, { vacuum: 'Ja', mat: 'Rostfritt stål' }, { ...ctx, origin: 'DE', from: 'DE' })
    expect(inom.notes.join(' ')).toContain('Intrastat')
  })
})

describe('ROI', () => {
  it('räknar grundfallet rätt', () => {
    const r = roi(ROI_DEFAULT)
    expect(r.hours).toBeCloseTo(100 / 3)
    expect(r.net).toBeCloseTo(10338.33, 2)
    expect(r.year).toBeCloseTo(124060)
    expect(r.roi).toBeCloseTo(345.2, 1)
  })
  it('visar förlust när effekten uteblir', () => {
    const r = roi({ ...ROI_DEFAULT, timeSaving: 0, errorReduction: 0 })
    expect(r.year).toBe(-2_995 * 12)
    expect(r.payback).toBeNull()
  })
})

describe('dokumentläsning', () => {
  const text = 'COMMERCIAL INVOICE\nSeller: Test Ltd., China\nCountry of origin: China\nNet weight: 1 200 kg\nHS code: 9401 39 00'
  it('känner igen dokumenttypen och läser fält', () => {
    expect(detectType(text)).toBe('invoice')
    const f = extractFields(text, 'invoice')
    expect(f.origin).toBe('China')
    expect(Object.values(f).join(' ')).toContain('9401')
  })
  it('hittar inte på fält som saknas', () => {
    expect(extractFields('COMMERCIAL INVOICE\nSeller: Test Ltd.', 'invoice').origin).toBeUndefined()
  })
})
