import type { Context } from 'hono';
import { html } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export type Markup = HtmlEscapedString | Promise<HtmlEscapedString>;

export const render = (c: Context, page: Markup, status: ContentfulStatusCode = 200) =>
  c.html(html`<!doctype html>${page}`, status);
