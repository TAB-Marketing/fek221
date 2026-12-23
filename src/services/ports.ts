/**
 * Gränssnitten som en skarp version ska implementera. Demon använder lokala adaptrar (demo.ts).
 * UI och state känner bara till de här typerna, så en adapter kan bytas utan att sidorna ändras.
 */
import type { Answers, Classification, ClassifyContext, Profile } from '@/engine/classify'
import type { ReviewInput } from '@/engine/documents'
import type { Check, DocRecord, Finding, Product } from '@/data/types'
import type { TariffLine } from '@/data/nomenclature'

export interface ImageFacts { width: number; height: number; colour: string; recognised: false | { profileId: string; confidence: number } }

/** Bild- och textmodell. Skarp version: anropa en egen backend som håller API-nyckeln, aldrig modellen direkt från webbläsaren. */
export interface ClassificationProvider {
  readonly name: string
  readonly simulated: boolean
  analyseImage(file: Blob): Promise<ImageFacts>
  classify(profile: Profile, answers: Answers, ctx: ClassifyContext, threshold: number): Promise<Classification>
}
/** Dokumenttolkning och kontroll. */
export interface DocumentReviewer {
  extract(file: File): Promise<Pick<DocRecord, 'type' | 'fields' | 'boxes' | 'lines' | 'reading'> & { text: string; draft?: boolean }>
  review(input: ReviewInput): Promise<{ checks: Check[]; findings: Finding[] }>
}
/** Affärssystem. Skarp version: OAuth i backend, köad synkronisering och idempotenta skrivningar. */
export interface ErpConnector {
  readonly id: string
  fetchProducts(): Promise<Product[]>
  pushCodes(rows: { sku: string; code: string }[]): Promise<{ written: number }>
}
/** Officiell tulldata, exempelvis Tullverkets fildistribution eller TARIC. */
export interface TariffSource {
  readonly version: string
  lookup(code: string): Promise<TariffLine | undefined>
}
