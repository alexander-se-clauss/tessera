package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class EnemyConfigJsonConverter implements AttributeConverter<EnemyConfigData, String> {

    @Override
    public String convertToDatabaseColumn(EnemyConfigData attribute) {
        return attribute == null ? null : JsonSupport.writeValue(attribute);
    }

    @Override
    public EnemyConfigData convertToEntityAttribute(String dbData) {
        return dbData == null ? null : JsonSupport.readValue(dbData, EnemyConfigData.class);
    }
}
