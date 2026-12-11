import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// 오프라인 PWA 및 안드로이드 APK(WebView) 대응용 로컬 워커 번들링
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export class PdfPasswordError extends Error {
  public readonly code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD';

  constructor(code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD') {
    super(
      code === 'NEED_PASSWORD'
        ? '암호화된 PDF입니다. 비밀번호(보통 생년월일 6자리)를 입력해 주세요.'
        : 'PDF 비밀번호가 일치하지 않습니다. 다시 확인해 주세요.'
    );
    this.name = 'PdfPasswordError';
    this.code = code;
  }
}

export interface ProcessedPagePart {
  pageNumber: number;
  mimeType: 'image/jpeg';
  base64Data: string; // data URL 헤더 제외 순수 base64
  extractedText: string;
}

export interface ProcessedDocument {
  fileName: string;
  totalPages: number;
  selectedPages: number[];
  parts: ProcessedPagePart[];
}

const MAX_ANALYZE_PAGES = 12;

/** 증권·담보표 핵심 페이지 판별 키워드 */
const HIGH_VALUE_KEYWORDS = [
  '보험증권', '계약사항', '보장내용', '담보사항', '특약명', '가입금액',
  '보험료', '납입기간', '보험기간', '만기', '피보험자', '계약자', '갱신',
  '진단비', '수술비', '실손', '후유장해', '배상책임'
];

/** 약관 본문(토큰 낭비 구간) 판별 키워드 */
const TERMS_STOP_KEYWORDS = [
  '보통약관', '특별약관 목차', '제1관 목적 및 용어의 정의', '제1조(목적)', '별표1'
];

/** PDF 페이지 중 약관을 제외하고 핵심 증권·담보표 페이지만 선별 */
async function selectRelevantPages(
  pdf: pdfjsLib.PDFDocumentProxy,
  maxPages: number
): Promise<{ pageNum: number; text: string }[]> {
  const total = pdf.numPages;
  const scanLimit = Math.min(total, 25); // 공식 증권 요약부는 보통 앞 25쪽 이내
  const candidates: { pageNum: number; text: string; score: number }[] = [];

  for (let p = 1; p <= scanLimit; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    // 4페이지 이후 약관 본문 진입 시 조기 중단
    if (p >= 4 && TERMS_STOP_KEYWORDS.some((kw) => text.includes(kw))) {
      break;
    }

    let score = p <= 3 ? 5 : 0; // 첫 3페이지(증권 표지·계약사항)는 기본 가산점
    for (const kw of HIGH_VALUE_KEYWORDS) {
      if (text.includes(kw)) score += 2;
    }

    candidates.push({ pageNum: p, text, score });
  }

  // 스캔 이미지 PDF(텍스트 레이어 없음)인 경우 앞부분 maxPages 순차 선택
  const hasTextLayer = candidates.some((c) => c.text.length > 30);
  if (!hasTextLayer) {
    return candidates.slice(0, maxPages).map(({ pageNum, text }) => ({ pageNum, text }));
  }

  // 점수 높은 상위 페이지 선별 후 원래 페이지 순서로 재정렬
  return candidates
    .filter((c) => c.score > 0 || c.pageNum <= 5)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPages)
    .sort((a, b) => a.pageNum - b.pageNum)
    .map(({ pageNum, text }) => ({ pageNum, text }));
}

/** PDF 단일 페이지를 JPEG Base64로 렌더링 (표 OCR 최적화 해상도 1.6x) */
async function renderPdfPageToJpeg(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNum: number
): Promise<string> {
  const page = await pdf.getPage(pageNum);
  const viewport = page.getViewport({ scale: 1.6 });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D 컨텍스트를 초기화할 수 없습니다.');

  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  // 흰색 배경 채우기 (투명 배경 JPEG 변환 시 검은 화면 방지)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  canvas.width = 0;
  canvas.height = 0;

  return dataUrl.split(',')[1];
}

/** 이미지 파일(JPG/PNG/WebP) 리사이징 및 JPEG Base64 변환 */
async function processImageFile(file: File): Promise<ProcessedDocument> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(bitmap.width * scale);
  canvas.height = Math.floor(bitmap.height * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이미지 처리용 Canvas 생성에 실패했습니다.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const base64Data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  canvas.width = 0;
  canvas.height = 0;

  return {
    fileName: file.name,
    totalPages: 1,
    selectedPages: [1],
    parts: [{ pageNumber: 1, mimeType: 'image/jpeg', base64Data, extractedText: '' }]
  };
}

/** 메인 진입점: PDF 또는 이미지 파일을 Gemini 입력용 데이터로 변환 */
export async function processInsuranceFile(
  file: File,
  password?: string,
  onProgress?: (msg: string) => void
): Promise<ProcessedDocument> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    onProgress?.('이미지 최적화 중...');
    return processImageFile(file);
  }

  onProgress?.('PDF 문서 열기 및 암호 확인 중...');
  const arrayBuffer = await file.arrayBuffer();

  let pdf: pdfjsLib.PDFDocumentProxy;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      password
    });
    pdf = await loadingTask.promise;
  } catch (err: unknown) {
    const pdfErr = err as { name?: string; code?: number };
    if (pdfErr?.name === 'PasswordException') {
      const isIncorrect = pdfErr.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD;
      throw new PdfPasswordError(isIncorrect ? 'INCORRECT_PASSWORD' : 'NEED_PASSWORD');
    }
    throw new Error('PDF 파일을 읽을 수 없습니다. 손상된 파일인지 확인해 주세요.');
  }

  onProgress?.(`총 ${pdf.numPages}쪽 중 핵심 증권·특약표 선별 중...`);
  const selected = await selectRelevantPages(pdf, MAX_ANALYZE_PAGES);

  const parts: ProcessedPagePart[] = [];
  for (let i = 0; i < selected.length; i++) {
    const { pageNum, text } = selected[i];
    onProgress?.(`페이지 변환 중 (${i + 1}/${selected.length}쪽)...`);
    const base64Data = await renderPdfPageToJpeg(pdf, pageNum);
    parts.push({
      pageNumber: pageNum,
      mimeType: 'image/jpeg',
      base64Data,
      extractedText: text
    });
  }

  await pdf.destroy();

  return {
    fileName: file.name,
    totalPages: pdf.numPages,
    selectedPages: selected.map((s) => s.pageNum),
    parts
  };
}