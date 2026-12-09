import { jsPDF } from 'jspdf';
import type { CandidateCV } from '../types/platform.ts';

export function exportCvToA4Pdf(cv: CandidateCV): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const isModern = cv.template === 'modern';
  const isTechnical = cv.template === 'technical';
  const accentRgb: [number, number, number] = isModern
    ? [30, 64, 175]
    : isTechnical
      ? [15, 23, 42]
      : [30, 41, 59];

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(12);
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(title.toUpperCase(), margin, y);
    y += 1.5;
    doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.setLineWidth(0.35);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;
    doc.setTextColor(15, 23, 42);
  };

  const drawWrappedText = (text: string, fontSize = 9.5, isBold = false, color: [number, number, number] = [51, 65, 85]) => {
    if (!text.trim()) return;
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, contentWidth);
    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, margin, y);
      y += fontSize * 0.44;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(cv.personalInfo.fullName || 'Candidate Name', margin, y);
  y += 6.5;

  if (cv.personalInfo.headline) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(cv.personalInfo.headline, margin, y);
    y += 5.5;
  }

  const contactParts = [
    cv.personalInfo.email,
    cv.personalInfo.phone,
    cv.personalInfo.city,
    cv.personalInfo.linkedin,
    cv.personalInfo.portfolio,
  ].filter(Boolean);

  if (contactParts.length > 0) {
    drawWrappedText(contactParts.join('  |  '), 8.8, false, [71, 85, 105]);
    y += 2;
  }

  const renderSection = (sectionKey: string) => {
    switch (sectionKey) {
      case 'summary':
        if (cv.summary.trim()) {
          drawSectionHeader('Professional Summary');
          drawWrappedText(cv.summary, 9.5);
          y += 1.5;
        }
        break;

      case 'experience':
        if (cv.experience.length > 0) {
          drawSectionHeader('Work Experience');
          for (const exp of cv.experience) {
            ensureSpace(14);
            drawWrappedText(`${exp.role} — ${exp.company}`, 10, true, [15, 23, 42]);
            drawWrappedText(
              `${exp.location ? `${exp.location} · ` : ''}${exp.startDate} – ${exp.endDate || 'Present'}`,
              8.5,
              false,
              [100, 116, 139],
            );
            if (exp.highlights) {
              drawWrappedText(exp.highlights, 9.2);
            }
            y += 2.5;
          }
        }
        break;

      case 'internships':
        if (cv.internships.length > 0) {
          drawSectionHeader('Internships');
          for (const intern of cv.internships) {
            ensureSpace(12);
            drawWrappedText(`${intern.role} — ${intern.company}`, 10, true, [15, 23, 42]);
            drawWrappedText(`${intern.startDate} – ${intern.endDate}`, 8.5, false, [100, 116, 139]);
            if (intern.highlights) drawWrappedText(intern.highlights, 9.2);
            y += 2;
          }
        }
        break;

      case 'education':
        if (cv.education.length > 0) {
          drawSectionHeader('Education');
          for (const edu of cv.education) {
            ensureSpace(12);
            drawWrappedText(`${edu.degree} in ${edu.field}`, 10, true, [15, 23, 42]);
            drawWrappedText(
              `${edu.institution} (${edu.startYear} – ${edu.endYear})${edu.gpa ? ` · GPA: ${edu.gpa}` : ''}`,
              8.8,
              false,
              [71, 85, 105],
            );
            y += 2;
          }
        }
        break;

      case 'skills':
        if (cv.skills.length > 0) {
          drawSectionHeader('Core Skills');
          drawWrappedText(cv.skills.join(' · '), 9.5);
          y += 1.5;
        }
        break;

      case 'projects':
        if (cv.projects.length > 0) {
          drawSectionHeader('Projects');
          for (const proj of cv.projects) {
            ensureSpace(12);
            drawWrappedText(`${proj.name}${proj.role ? ` (${proj.role})` : ''}`, 9.8, true, [15, 23, 42]);
            if (proj.link) drawWrappedText(proj.link, 8.3, false, accentRgb);
            if (proj.description) drawWrappedText(proj.description, 9.2);
            y += 2;
          }
        }
        break;

      case 'certifications':
        if (cv.certifications.length > 0) {
          drawSectionHeader('Certifications');
          for (const cert of cv.certifications) {
            ensureSpace(8);
            drawWrappedText(`${cert.name} — ${cert.issuer} (${cert.year})`, 9.2);
          }
          y += 1.5;
        }
        break;

      case 'languages':
        if (cv.languages.length > 0) {
          drawSectionHeader('Languages');
          drawWrappedText(
            cv.languages.map((l) => `${l.language} (${l.proficiency})`).join(' · '),
            9.3,
          );
          y += 1.5;
        }
        break;

      case 'references':
        if (cv.references.length > 0) {
          drawSectionHeader('References');
          for (const ref of cv.references) {
            ensureSpace(10);
            drawWrappedText(`${ref.name} — ${ref.title}, ${ref.organization} (${ref.contact})`, 9);
          }
        }
        break;
    }
  };

  const order =
    cv.sectionOrder && cv.sectionOrder.length > 0
      ? cv.sectionOrder
      : ['summary', 'experience', 'internships', 'education', 'skills', 'projects', 'certifications', 'languages', 'references'];

  for (const key of order) {
    renderSection(key);
  }

  const filename = `${(cv.title || cv.personalInfo.fullName || 'AddisWork_CV').replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
  doc.save(filename);
}
