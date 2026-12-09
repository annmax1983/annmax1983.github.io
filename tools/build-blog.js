/* Rebuild the blog card grids from tools/posts.json.
 *
 * Source of truth: tools/posts.json, sorted newest first.
 * Outputs:
 *   - blog.html       : all articles
 *   - index.html      : latest 6 articles
 *   - blog/*.html     : author card + newer/older pagination
 *
 * Usage: node tools/build-blog.js
 *
 * The first run also bootstraps tools/posts.json from the cards that were
 * already present in blog.html, so existing titles/tags are preserved.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const postsPath = path.join(root, 'tools', 'posts.json');
const sitemapPath = path.join(root, 'sitemap.xml');
const blogPath = path.join(root, 'blog.html');
const indexPath = path.join(root, 'index.html');

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function escapeAttr(value) {
  return decodeEntities(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildDateMap() {
  const xml = read(sitemapPath);
  const map = {};
  const urlPattern = /<url>([\s\S]*?)<\/url>/g;
  let match;
  while ((match = urlPattern.exec(xml))) {
    const block = match[1];
    const loc = (block.match(/<loc>([^<]+)<\/loc>/) || [])[1];
    const lastmod = (block.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
    if (!loc || !lastmod) continue;
    const file = loc.split('/blog/')[1];
    if (file) map['blog/' + file] = lastmod;
  }
  return map;
}

function parseCards(html) {
  const start = html.indexOf('<!-- BLOG_CARDS:START -->');
  const end = html.indexOf('<!-- BLOG_CARDS:END -->');
  if (start === -1 || end === -1) {
    throw new Error('BLOG_CARDS markers are missing from blog.html');
  }
  const section = html.slice(start, end);
  const dateMap = buildDateMap();
  const posts = [];
  const cardPattern = /<a href="(blog\/[^"]+)" class="blog-card reveal">([\s\S]*?)<\/a>/g;
  let match;
  while ((match = cardPattern.exec(section))) {
    const file = match[1];
    const body = match[2];
    const month = (body.match(/<div class="blog-date">([^<]+)<\/div>/) || [])[1] || '';
    const title = ((body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '').trim();
    const desc = ((body.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '').trim();
    const tags = [];
    const tagPattern = /<span class="blog-tag">([\s\S]*?)<\/span>/g;
    let tagMatch;
    while ((tagMatch = tagPattern.exec(body))) {
      tags.push(decodeEntities(tagMatch[1]).trim());
    }
    const date = dateMap[file] || (month ? month + '-01' : '1970-01-01');
    posts.push({ file, date, title, desc, tags });
  }
  return posts;
}

function cardHtml(post) {
  const tags = post.tags
    .map(function (tag) {
      return '      <span class="blog-tag">' + tag + '</span>';
    })
    .join('\n');
  return [
    '    <a href="' + post.file + '" class="blog-card reveal" data-date="' + post.date + '" data-tags="' + escapeAttr(post.tags.join(',')) + '">',
    '      <div class="blog-date">' + post.date.slice(0, 7) + '</div>',
    '      <h3>' + post.title + '</h3>',
    '      <p>' + post.desc + '</p>',
    tags,
    '    </a>'
  ]
    .filter(function (line) { return line !== ''; })
    .join('\n');
}

function replaceGrid(html, posts) {
  const start = html.indexOf('<!-- BLOG_CARDS:START -->');
  const end = html.indexOf('<!-- BLOG_CARDS:END -->');
  if (start === -1 || end === -1) {
    throw new Error('BLOG_CARDS markers are missing');
  }
  const cards = posts.map(cardHtml).join('\n\n');
  return (
    html.slice(0, start) +
    '<!-- BLOG_CARDS:START -->\n' +
    cards +
    '\n    <!-- BLOG_CARDS:END -->' +
    html.slice(end + '<!-- BLOG_CARDS:END -->'.length)
  );
}

const RELATED_OLD = '<h2>Related Articles</h2>';
const RELATED_NEW = '<h2 id="related"><span id="relatedTitle">Related Articles</span></h2>';
const FOOTER_START = '<!-- ARTICLE_FOOTER:START -->';
const FOOTER_END = '<!-- ARTICLE_FOOTER:END -->';

function paginationLink(post, label) {
  if (!post) {
    return '    <span class="post-pagination-link is-empty" aria-hidden="true"></span>';
  }
  return [
    '    <a class="post-pagination-link" href="./' + path.basename(post.file) + '">',
    '      <span class="post-pagination-label">' + label + '</span>',
    '      <span class="post-pagination-title">' + post.title + '</span>',
    '    </a>'
  ].join('\n');
}

function articleFooter(posts, index) {
  const newer = index > 0 ? posts[index - 1] : null;
  const older = index < posts.length - 1 ? posts[index + 1] : null;
  return [
    FOOTER_START,
    '<div class="post-author">',
    '  <div class="post-author-avatar" aria-hidden="true">A</div>',
    '  <div class="post-author-body">',
    '    <strong>AnnMax</strong>',
    '    <p>Full-stack developer with 18 years of experience. I build privacy-first browser extensions and local-first tools, and write about the engineering behind them.</p>',
    '    <div class="post-author-links"><a href="../#about">About</a><a href="../#contact">Contact</a></div>',
    '  </div>',
    '</div>',
    '<nav class="post-pagination" aria-label="Article navigation">',
    paginationLink(newer, 'Newer'),
    paginationLink(older, 'Older'),
    '</nav>',
    FOOTER_END
  ].join('\n');
}

function enhanceArticles(posts) {
  let updated = 0;
  let skipped = 0;

  posts.forEach(function (post, index) {
    const file = path.join(root, post.file);
    if (!fs.existsSync(file)) {
      skipped += 1;
      return;
    }

    let html = read(file);
    const block = articleFooter(posts, index);
    const start = html.indexOf(FOOTER_START);
    const end = html.indexOf(FOOTER_END);

    if (start !== -1 && end !== -1 && end > start) {
      html = html.slice(0, start) + block + html.slice(end + FOOTER_END.length);
    } else {
      const oldAt = html.indexOf(RELATED_OLD);
      const newAt = html.indexOf(RELATED_NEW);
      const at = oldAt !== -1 ? oldAt : newAt;
      if (at === -1) {
        skipped += 1;
        return;
      }
      html = html.slice(0, at) + block + '\n\n' + html.slice(at);
    }

    fs.writeFileSync(file, html, 'utf8');
    updated += 1;
  });

  console.log('Enhanced article footers: ' + updated + (skipped ? ' (skipped ' + skipped + ')' : '') + '.');
}

function main() {
  let posts;

  if (fs.existsSync(postsPath)) {
    posts = JSON.parse(read(postsPath));
  } else {
    posts = parseCards(read(blogPath));
    fs.writeFileSync(postsPath, JSON.stringify(posts, null, 2) + '\n', 'utf8');
    console.log('Created tools/posts.json with ' + posts.length + ' posts.');
  }

  posts.sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });

  fs.writeFileSync(postsPath, JSON.stringify(posts, null, 2) + '\n', 'utf8');
  fs.writeFileSync(blogPath, replaceGrid(read(blogPath), posts), 'utf8');
  fs.writeFileSync(indexPath, replaceGrid(read(indexPath), posts.slice(0, 6)), 'utf8');
  enhanceArticles(posts);

  console.log('Rebuilt blog.html with ' + posts.length + ' cards.');
  console.log('Rebuilt index.html with latest 6 cards.');
  console.log('Newest: ' + posts[0].date + ' — ' + posts[0].title);
  console.log('Oldest: ' + posts[posts.length - 1].date + ' — ' + posts[posts.length - 1].title);
}

main();
