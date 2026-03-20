const models = require('../../../server/models');
const logging = require('@tryghost/logging');

/**
 * Gift link middleware — validates ?gft= query parameter and injects
 * a synthetic paid member so content gating grants access.
 */
module.exports = async function giftLinkMiddleware(req, res, next) {
    const token = req.query.gft;

    if (!token) {
        return next();
    }

    try {
        const post = await models.Post.findOne(
            {gift_uuid: token, status: 'published'},
            {withRelated: ['tiers']}
        );

        if (!post) {
            return next();
        }

        const visibility = post.get('visibility');

        // Public posts don't need a gift link
        if (visibility === 'public') {
            return next();
        }

        // Build synthetic member based on post visibility
        const syntheticMember = {
            uuid: null,
            email: null,
            name: null,
            subscriptions: [],
            status: 'paid',
            products: []
        };

        if (visibility === 'tiers') {
            const tiers = post.related('tiers');
            if (tiers && tiers.length) {
                syntheticMember.products = tiers.map(tier => ({
                    slug: tier.get('slug')
                }));
            }
        } else if (visibility === 'members') {
            syntheticMember.status = 'free';
        }

        req.member = syntheticMember;
        res.locals.member = syntheticMember;
    } catch (err) {
        logging.error(err);
    }

    next();
};
