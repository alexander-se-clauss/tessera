package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class EquipmentJsonConverter implements AttributeConverter<EquipmentData, String> {

    @Override
    public String convertToDatabaseColumn(EquipmentData attribute) {
        return attribute == null ? null : JsonSupport.writeValue(attribute);
    }

    @Override
    public EquipmentData convertToEntityAttribute(String dbData) {
        return dbData == null ? null : JsonSupport.readValue(dbData, EquipmentData.class);
    }
}
