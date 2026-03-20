const {createAddColumnMigration} = require('../../utils');

module.exports = createAddColumnMigration('posts', 'gift_uuid', {
    type: 'string',
    maxlength: 36,
    nullable: true,
    validations: {isUUID: true}
});
