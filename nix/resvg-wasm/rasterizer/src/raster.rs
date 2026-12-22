//! SVG to PNG over Rust's own slices, with the faces offered so far.

use std::cell::RefCell;
use std::sync::Arc;

use resvg::tiny_skia;
use resvg::usvg;

// Four bytes a pixel, so a 268 MB image. An allocation this module cannot
// satisfy aborts it rather than unwinding, and a pixel count fitting in a
// 32-bit usize reaches that band long before it overflows, so what is
// drawable is decided before the pixmap is asked for.
const MOST_PIXELS: u64 = 1 << 26;

thread_local! {
    static FONTS: RefCell<Arc<usvg::fontdb::Database>> =
        RefCell::new(Arc::new(usvg::fontdb::Database::new()));
}

pub(crate) struct Raster {
    pub(crate) width: u32,
    pub(crate) height: u32,
    pub(crate) png: Vec<u8>,
}

// Faces stack in call order, and the answer is the number of faces the
// database gained: 0 is a buffer holding no face this renderer reads, which
// would otherwise draw text in another caller's font or in none.
pub(crate) fn offered(face: Vec<u8>) -> usize {
    FONTS.with_borrow_mut(|held| {
        let known = held.len();
        let fonts = Arc::make_mut(held);
        fonts.load_font_data(face);
        fall_back_to_first(fonts);
        fonts.len() - known
    })
}

// usvg answers an unmatched family with its serif generic, which resolves
// through these names and defaults to faces no caller here loads. Left alone,
// a document asking for Helvetica draws no text at all.
fn fall_back_to_first(fonts: &mut usvg::fontdb::Database) {
    let Some((family, _)) = fonts
        .faces()
        .next()
        .and_then(|face| face.families.first())
        .cloned()
    else {
        return;
    };
    fonts.set_serif_family(family.clone());
    fonts.set_sans_serif_family(family.clone());
    fonts.set_cursive_family(family.clone());
    fonts.set_fantasy_family(family.clone());
    fonts.set_monospace_family(family);
}

pub(crate) fn rasterize(svg: &[u8], long_edge: u32) -> Result<Raster, String> {
    let offered = FONTS.with_borrow(Arc::clone);
    let fonts = usvg::FontdbResolver::new(move || offered);
    let tree = usvg::Tree::from_data(svg, &usvg::Options::default(), &resolvers(&fonts))
        .map_err(|refusal| refusal.to_string())?;
    let scale = scale_of(tree.size(), long_edge);
    let width = pixels(tree.size().width() * scale);
    let height = pixels(tree.size().height() * scale);
    if u64::from(width) * u64::from(height) > MOST_PIXELS {
        return Err(format!(
            "a {width} by {height} pixel image is past the {MOST_PIXELS} pixels drawn at most"
        ));
    }
    let mut pixmap = tiny_skia::Pixmap::new(width, height)
        .ok_or_else(|| format!("a {width} by {height} pixel image is not one to draw"))?;
    resvg::render(
        &tree,
        tiny_skia::Transform::from_scale(scale, scale),
        &mut pixmap.as_mut(),
    );
    let png = encoded(pixmap)
        .map_err(|refusal| format!("the image did not encode as a PNG: {refusal}"))?;
    Ok(Raster { width, height, png })
}

// tiny-skia's own encode_png leaves the png crate's adaptive filter on, which
// tries every filter on every row and costs most of a render: about 45 of 60
// ms for a typical diagram at 1568 pixels. A diagram is flat colour, which
// DEFLATE compresses best unfiltered, so this writes no filter, in a fifth of
// the time and about a quarter fewer bytes. Taking the pixmap demultiplies
// it in place, where tiny-skia's copies it first.
fn encoded(pixmap: tiny_skia::Pixmap) -> Result<Vec<u8>, png::EncodingError> {
    let (width, height) = (pixmap.width(), pixmap.height());
    let pixels = pixmap.take_demultiplied();
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.set_compression(png::Compression::Balanced);
    encoder.set_filter(png::Filter::NoFilter);
    encoder.write_header()?.write_image_data(&pixels)?;
    Ok(png)
}

// No image is resolved from an href in the document render is given. usvg's
// default resolve_data takes a data URL's bytes as an image, and an SVG among
// them as a nested document. Its default resolve_string treats any other href
// as a file path, on a target with no syscall to reach one. Both answer None
// here. These resolvers do not reach the SVG glyphs of a face add_font took:
// usvg parses each with its own defaults, so a data URL image in one resolves.
fn resolvers(fonts: &usvg::FontdbResolver) -> usvg::Resolvers<'_> {
    usvg::Resolvers {
        image_href: usvg::ImageHrefResolver {
            resolve_data: Box::new(|_mime, _data, _options, _resolvers| None),
            resolve_string: Box::new(|_href, _options, _resolvers| None),
        },
        font: fonts,
    }
}

fn scale_of(size: usvg::Size, long_edge: u32) -> f32 {
    match long_edge {
        0 => 1.0,
        edge => edge as f32 / size.width().max(size.height()),
    }
}

fn pixels(edge: f32) -> u32 {
    edge.round().max(1.0) as u32
}
