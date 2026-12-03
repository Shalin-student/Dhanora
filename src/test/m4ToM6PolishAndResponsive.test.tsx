import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { LEGAL_DOCUMENT_SECTIONS } from '../data/legalDocuments';
import { resetMemoryFallbackForTests } from '../storage/repository';

describe('M4–M6: Adapted Legal Pages, Competitor-Benchmarked Hero & PDF Container Ladder', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryFallbackForTests();
    window.history.replaceState({}, '', '/');
  });

  it('renders adapted Mobbin-polished Privacy Policy & Terms inside 720px reading column without Mobbin/Singapore leaks', () => {
    window.history.replaceState({}, '', '/privacy');
    const { container } = render(<App />);

    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByText(/Effective date: May 16, 2026/i)).toBeInTheDocument();

    // PDF long-form reading container (680-760px -> max-w-[720px])
    const mainEl = container.querySelector('main');
    expect(mainEl?.className).toContain('max-w-[720px]');
    // Zero Mobbin / Singapore / AI credit unrelated clauses leaked
    expect(document.body.textContent).not.toMatch(/Mobbin Pte\. Ltd\.|AI Credit|Singapore law/i);
    // Warm Domestic Wealth light surface preserved (not dark charcoal)
    expect(container.firstElementChild?.className).toContain('bg-mesh-hero');

    // Switch to Terms of Service & confirm India/Gujarat governing law + bilingual switch
    fireEvent.click(screen.getByRole('button', { name: 'Terms of Service' }));
    expect(screen.getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
    expect(screen.getAllByText(/laws of India/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Gujarat, India/i).length).toBeGreaterThanOrEqual(1);

    const switcher = screen.getByTestId('language-switcher');
    fireEvent.click(switcher.querySelectorAll('button')[1]);
    expect(screen.getByRole('heading', { name: 'સેવાની શરતો' })).toBeInTheDocument();
    expect(screen.getByText(/અમલી તારીખ: 16 મે, 2026/)).toBeInTheDocument();
  });

  it('keeps both Privacy and Terms legal data cleanly structured across English and Gujarati', () => {
    expect(LEGAL_DOCUMENT_SECTIONS.privacy.length).toBeGreaterThanOrEqual(6);
    expect(LEGAL_DOCUMENT_SECTIONS.terms.length).toBeGreaterThanOrEqual(6);
    for (const sec of [...LEGAL_DOCUMENT_SECTIONS.privacy, ...LEGAL_DOCUMENT_SECTIONS.terms]) {
      expect(sec.headingEn.length).toBeGreaterThan(5);
      expect(sec.headingGu.length).toBeGreaterThan(5);
      expect(sec.paragraphsEn.length).toBeGreaterThanOrEqual(1);
      expect(sec.paragraphsGu.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('renders focused editorial homepage layout, sample CTA, container ladder, and ₹1/₹2 pricing', () => {
    const { container } = render(<App />);

    // Container ladder: 1280px main, 720px FAQ, overflow-x-clip guard
    expect(container.innerHTML).toContain('max-w-[1280px]');
    expect(container.innerHTML).toContain('max-w-[720px]');
    expect(container.firstElementChild?.className).toContain('overflow-x-clip');

    // Primary Explore sample month CTA, Sign in accessible without scrolling, and zero Mint Verified clutter
    expect(screen.getAllByRole('button', { name: /Explore a sample month/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Sign in/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Mint Verified/i)).not.toBeInTheDocument();

    // ₹1 and ₹2 intro INR pricing preserved intact
    expect(screen.getByText('₹1')).toBeInTheDocument();
    expect(screen.getByText('₹2')).toBeInTheDocument();
  });
});
