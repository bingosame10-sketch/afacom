import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { supabase } from '../config/supabase.js';

const articleCategories = [
  'Histoire Royale',
  'Peuples & Civilisations',
  'Diaspora & Identité',
  'Art & Artisanat',
  'Figures Historiques',
] as const;

const normalizeParagraphs = (value: unknown): string[] => {
  const paragraphs = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/\r?\n\s*\r?\n/)
      : [];
  return paragraphs
    .filter((paragraph): paragraph is string => typeof paragraph === 'string')
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
};

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
    : [];

const slugify = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'article';

// Lister tous les articles
export async function listArticles(_request: Request, response: Response) {
  if (!supabase) {
    response.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  try {
    const { data, error } = await supabase
      .from('articles')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('Erreur Supabase lors du listing des articles :', error);
      response.status(500).json({ error: error.message });
      return;
    }

    response.set('Cache-Control', 'public, max-age=30, s-maxage=60');
    response.json(data ?? []);
  } catch (err: any) {
    console.error('Erreur serveur lors du listing des articles :', err);
    response.status(500).json({ error: err.message || 'Server error' });
  }
}

export async function listAdminArticles(_request: Request, response: Response) {
  if (!supabase) {
    response.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  try {
    const { data, error } = await supabase
      .from('articles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erreur Supabase lors du listing admin des articles :', error);
      response.status(500).json({ error: error.message });
      return;
    }

    response.json(data ?? []);
  } catch (err: any) {
    console.error('Erreur serveur lors du listing admin des articles :', err);
    response.status(500).json({ error: err.message || 'Server error' });
  }
}

// Créer un nouvel article
export async function createArticle(request: Request, response: Response) {
  if (!supabase) {
    response.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  try {
    const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
      ? request.body as Record<string, unknown>
      : {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const category = typeof body.category === 'string' ? body.category : 'Histoire Royale';
    const subtitleValue = body.subtitle ?? body.excerpt ?? body.summary;
    const subtitle = typeof subtitleValue === 'string' ? subtitleValue.trim() : '';
    const leadValue = body.leadParagraph ?? body.lead_paragraph ?? body.summary ?? subtitle;
    const leadParagraph = typeof leadValue === 'string' ? leadValue.trim() : '';
    const content = normalizeParagraphs(body.content);

    if (!title) {
      response.status(400).json({ error: 'Le titre de l’article est obligatoire.' });
      return;
    }
    if (!articleCategories.includes(category as (typeof articleCategories)[number])) {
      response.status(400).json({ error: 'La catégorie de l’article est invalide.' });
      return;
    }
    if (!leadParagraph || content.length === 0) {
      response.status(400).json({ error: 'Le résumé et le contenu de l’article sont obligatoires.' });
      return;
    }

    const coverImageValue = body.coverImage ?? body.cover_image ?? body.cover_image_url ?? body.image_url;
    const coverImage = typeof coverImageValue === 'string' ? coverImageValue.trim() : '';
    const authorValue = body.author;
    const author = authorValue && typeof authorValue === 'object' && !Array.isArray(authorValue)
      ? authorValue
      : { name: 'AFACOM', role: 'Rédaction', avatar: '' };
    const publishDateValue = body.publishDate ?? body.publish_date;
    const publishDate = typeof publishDateValue === 'string' && publishDateValue
      ? publishDateValue
      : new Date().toISOString().slice(0, 10);
    const words = `${leadParagraph} ${content.join(' ')}`.trim().split(/\s+/).length;

    const legacyPayload = {
      title,
      subtitle: subtitle || leadParagraph,
      category,
      read_time: typeof body.readTime === 'string' ? body.readTime : `${Math.max(1, Math.ceil(words / 200))} min`,
      author,
      publish_date: publishDate,
      cover_image: coverImage,
      lead_paragraph: leadParagraph,
      content,
      historical_highlights: toStringArray(body.historicalHighlights ?? body.historical_highlights),
      historical_era: body.historicalEra ?? body.historical_era ?? '',
      region: body.region ?? '',
      related_fabric: body.relatedFabric ?? body.related_fabric ?? '',
      tags: toStringArray(body.tags),
    };

    const modernPayload = {
      slug: `${slugify(title)}-${randomUUID().slice(0, 8)}`,
      title,
      excerpt: subtitle || leadParagraph,
      category,
      read_time: typeof body.readTime === 'string' ? body.readTime : `${Math.max(1, Math.ceil(words / 200))} min`,
      author,
      cover_image_url: coverImage,
      lead_paragraph: leadParagraph,
      content: content.join('\n\n'),
      historical_highlights: toStringArray(body.historicalHighlights ?? body.historical_highlights),
      historical_era: body.historicalEra ?? body.historical_era ?? '',
      region: body.region ?? '',
      related_fabric: body.relatedFabric ?? body.related_fabric ?? null,
      tags: toStringArray(body.tags),
      published: true,
      publish_date: publishDate,
      updated_at: new Date().toISOString(),
    };

    let { data, error } = await supabase
      .from('articles')
      .insert([legacyPayload])
      .select();

    if (error && (error.code === '42703' || error.code === 'PGRST204')) {
      const modernResult = await supabase
        .from('articles')
        .insert([modernPayload])
        .select();
      data = modernResult.data;
      error = modernResult.error;
    }

    if (error) {
      console.error('Erreur Supabase à la création de l\'article :', error);
      response.status(500).json({ error: error.message });
      return;
    }

    if (!data?.[0]) {
      response.status(500).json({ error: 'La création de l’article n’a retourné aucun résultat.' });
      return;
    }
    response.status(201).json(data[0]);
  } catch (err: any) {
    console.error('Erreur serveur lors de la création de l\'article :', err);
    response.status(500).json({ error: err.message || 'Server error' });
  }
}

// Mettre à jour un article
export async function updateArticle(request: Request, response: Response) {
  if (!supabase) {
    response.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  try {
    const { id } = request.params;
    const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
      ? request.body as Record<string, unknown>
      : {};

    const payload: Record<string, unknown> = {};

    if (body.title !== undefined) {
      if (typeof body.title !== 'string' || !body.title.trim()) {
        response.status(400).json({ error: 'Le titre de l’article est invalide.' });
        return;
      }
      payload.title = body.title.trim();
    }
    if (body.subtitle !== undefined || body.excerpt !== undefined) {
      payload.excerpt = body.subtitle ?? body.excerpt;
    }
    if (body.category !== undefined) {
      if (typeof body.category !== 'string' || !articleCategories.includes(body.category as (typeof articleCategories)[number])) {
        response.status(400).json({ error: 'La catégorie de l’article est invalide.' });
        return;
      }
      payload.category = body.category;
    }
    if (body.read_time !== undefined || body.readTime !== undefined) {
      payload.read_time = body.read_time ?? body.readTime;
    }
    if (body.author !== undefined) payload.author = body.author;
    if (body.publish_date !== undefined || body.publishDate !== undefined) {
      payload.publish_date = body.publish_date ?? body.publishDate;
    }
    if (body.cover_image !== undefined || body.coverImage !== undefined || body.cover_image_url !== undefined || body.image_url !== undefined) {
      payload.cover_image_url = body.coverImage ?? body.cover_image_url ?? body.cover_image ?? body.image_url;
    }
    if (body.lead_paragraph !== undefined || body.leadParagraph !== undefined || body.summary !== undefined) {
      payload.lead_paragraph = body.leadParagraph ?? body.lead_paragraph ?? body.summary;
    }
    if (body.content !== undefined) {
      const paragraphs = normalizeParagraphs(body.content);
      if (paragraphs.length === 0) {
        response.status(400).json({ error: 'Le contenu de l’article ne peut pas être vide.' });
        return;
      }
      payload.content = paragraphs.join('\n\n');
    }
    if (body.historical_highlights !== undefined || body.historicalHighlights !== undefined) {
      const hh = body.historical_highlights ?? body.historicalHighlights;
      payload.historical_highlights = toStringArray(hh);
    }
    if (body.historical_era !== undefined || body.historicalEra !== undefined) {
      payload.historical_era = body.historical_era ?? body.historicalEra;
    }
    if (body.region !== undefined) payload.region = body.region;
    if (body.related_fabric !== undefined || body.relatedFabric !== undefined) {
      payload.related_fabric = body.related_fabric ?? body.relatedFabric;
    }
    if (body.tags !== undefined) {
      payload.tags = toStringArray(body.tags);
    }
    if (body.published !== undefined) payload.published = body.published === true;
    if (Object.keys(payload).length === 0) {
      response.status(400).json({ error: 'Aucune modification à enregistrer.' });
      return;
    }
    payload.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('articles')
      .update(payload)
      .eq('id', id)
      .select();

    if (error) {
      console.error('Erreur Supabase à la mise à jour de l\'article :', error);
      response.status(500).json({ error: error.message });
      return;
    }

    if (!data?.[0]) {
      response.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    response.json(data[0]);
  } catch (err: any) {
    console.error('Erreur serveur lors de la mise à jour de l\'article :', err);
    response.status(500).json({ error: err.message || 'Server error' });
  }
}

// Supprimer un article
export async function deleteArticle(request: Request, response: Response) {
  if (!supabase) {
    response.status(503).json({ error: 'Supabase is not configured' });
    return;
  }

  try {
    const { id } = request.params;

    const { data, error } = await supabase
      .from('articles')
      .delete()
      .eq('id', id)
      .select('id');

    if (error) {
      console.error('Erreur Supabase à la suppression de l\'article :', error);
      response.status(500).json({ error: error.message });
      return;
    }

    if (!data?.length) {
      response.status(404).json({ error: 'Article introuvable.' });
      return;
    }

    response.json({ message: 'Article supprimé avec succès' });
  } catch (err: any) {
    console.error('Erreur serveur lors de la suppression de l\'article :', err);
    response.status(500).json({ error: err.message || 'Server error' });
  }
}